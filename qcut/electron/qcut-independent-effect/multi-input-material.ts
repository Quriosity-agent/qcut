import { checkProfiles, type EffectSelection } from "./availability.js";
import { pipeline } from "node:stream/promises";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";
import { TEMPLATE_ASSETS } from "./multi-input-assets.js";
import { TEMPLATE_PROFILES, type TemplateProfile } from "./multi-input-plan.js";
import { hasLumiHost } from "./lumi-host.js";
import { decodeEffectImage, readEffectAsset } from "./texture-asset.js";

interface Request {
	profile: TemplateProfile;
	signal?: AbortSignal;
}
type Asset = (typeof TEMPLATE_ASSETS)[string]["data"];

async function bytes({ profile, signal, asset }: Request & { asset: Asset }) {
	const { file, size, sha256 } = asset;
	return readEffectAsset({
		...profile,
		segments: file.split("/"),
		size,
		sha256,
		signal,
	});
}

export async function availableTemplates(selection: EffectSelection = {}) {
	if (!(await hasLumiHost())) return new Set<string>();
	return checkProfiles({
		profiles: TEMPLATE_PROFILES,
		selection,
		check: async ({ profile }) => {
			const { data, shaders, images, video } =
				TEMPLATE_ASSETS[profile.effectId];
			const files = [data, ...shaders, ...images, ...(video ? [video] : [])];
			const checks = await Promise.all(
				files.map(async (asset) => Boolean(await bytes({ profile, asset })))
			);
			return checks.every(Boolean) ? profile.effectId : undefined;
		},
	});
}

async function decodeOverlay({
	source,
	signal,
}: {
	source: Buffer;
	signal: AbortSignal;
}) {
	const decoder = startFilterLabFfmpeg({
		signal,
		args: [
			"-i",
			"pipe:0",
			"-an",
			"-frames:v",
			"76",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"pipe:1",
		],
	});
	const chunks: Buffer[] = [];
	decoder.process.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
	await Promise.all([
		decoder.completion,
		pipeline([source], decoder.process.stdin, { signal }),
	]);
	signal.throwIfAborted();
	const pixels = Buffer.concat(chunks);
	const width = 168,
		height = 300,
		length = width * height * 4;
	if (pixels.length !== 75 * length) throw new Error("Invalid photo overlay.");
	const blank = Buffer.alloc(length);
	return {
		width,
		height,
		frame({ seconds }: { seconds: number }) {
			const index = Math.floor(seconds * 30 + 1e-7);
			return index < 0 || index >= 75
				? blank
				: pixels.subarray(index * length, (index + 1) * length);
		},
	};
}

export async function loadTemplate({
	profile,
	signal,
	width,
	height,
	select,
}: Request & {
	signal: AbortSignal;
	width: number;
	height: number;
	select?: (options: {
		data: unknown;
		width: number;
		height: number;
	}) => readonly string[];
}) {
	const assets = TEMPLATE_ASSETS[profile.effectId];
	async function read(asset: Asset) {
		const file = await bytes({ profile, signal, asset });
		if (!file)
			throw new Error("Missing or invalid multi-input effect material.");
		return file;
	}
	const data: unknown = JSON.parse((await read(assets.data)).toString("utf8"));
	const ids = select?.({ data, width, height });
	const selected = ids
		? ids.map((id) => {
				const image = assets.images.find((entry) => entry.id === id);
				if (!image) throw new Error("Missing template image.");
				return image;
			})
		: assets.images;
	const [shaders, images, video] = await Promise.all([
		Promise.all(assets.shaders.map(read)),
		Promise.all(
			selected.map(async (asset) => {
				const { width, height } = asset;
				const rgba = await decodeEffectImage({
					bytes: await read(asset),
					pixels: width * height,
					signal,
				});
				for (let index = 0; index < rgba.length; index += 4) {
					const alpha = rgba[index + 3] / 255;
					if (alpha === 1) continue;
					for (let c = index; c < index + 3; c++)
						rgba[c] = Math.round(rgba[c] * alpha);
				}
				return { width, height, rgba };
			})
		),
		assets.video
			? read(assets.video).then((source) => decodeOverlay({ source, signal }))
			: undefined,
	]);
	return { data, shaders, images, video };
}
