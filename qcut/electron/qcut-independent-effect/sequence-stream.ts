import { checkProfiles, type EffectSelection } from "./availability.js";
import { ripple } from "./sequence-ripple.js";
import { prepareSequenceMaterial, textureBytes } from "./sequence-material.js";
import { advancedSequenceTime, shakeSequenceInput } from "./sequence-motion.js";
import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { SEQUENCE_PRESETS, type SequencePreset } from "./sequence-presets.js";
import {
	createSequenceBlend,
	selectSequenceTexture,
	sequenceFrameIndex,
} from "./sequence.js";

export type SequenceFiles = Pick<
	SequencePreset,
	| "effectId"
	| "packageHash"
	| "directory"
	| "prefix"
	| "startIndex"
	| "frames"
	| "digits"
	| "size"
	| "sha256"
> & {
	singleFile?: boolean;
	unnumberedFirst?: boolean;
	fileNumbers?: readonly number[];
	numberWidths?: readonly number[];
	extension?: "png" | "jpg";
};

export function sequenceNames({
	profile,
}: {
	profile: Pick<
		SequenceFiles,
		| "prefix"
		| "frames"
		| "digits"
		| "startIndex"
		| "fileNumbers"
		| "numberWidths"
		| "extension"
		| "singleFile"
		| "unnumberedFirst"
	>;
}): string[] {
	const {
		fileNumbers,
		numberWidths,
		extension = "png",
		frames,
		prefix,
		digits = 1,
		startIndex = 0,
	} = profile;
	if (extension !== "jpg" && extension !== "png")
		throw new Error("Invalid texture sequence format.");
	if (profile.unnumberedFirst) {
		if (
			profile.singleFile ||
			fileNumbers ||
			numberWidths ||
			!Number.isSafeInteger(frames) ||
			frames < 2 ||
			frames > 65536 ||
			!/^[a-zA-Z0-9_~-]+$/.test(prefix)
		)
			throw new Error("Invalid sequence lead frame.");
		return [
			prefix + "." + extension,
			...sequenceNames({
				profile: { ...profile, frames: frames - 1, unnumberedFirst: false },
			}),
		];
	}
	if (profile.singleFile) {
		if (
			frames !== 1 ||
			fileNumbers ||
			numberWidths ||
			startIndex !== 0 ||
			!/^[a-zA-Z0-9_~-]+$/.test(prefix)
		)
			throw new Error("Invalid static texture name.");
		return [prefix + "." + extension];
	}
	if (
		numberWidths &&
		(numberWidths.length !== frames ||
			numberWidths.some((n) => !Number.isInteger(n) || n < 1 || n > 12))
	)
		throw new Error("Invalid texture number widths.");
	if (
		fileNumbers &&
		(fileNumbers.length !== frames ||
			fileNumbers.some((value) => !Number.isSafeInteger(value) || value < 0))
	)
		throw new Error("Invalid texture sequence numbers.");
	return Array.from(
		{ length: frames },
		(_, index) =>
			prefix +
			String(fileNumbers?.[index] ?? index + startIndex).padStart(
				numberWidths?.[index] ?? digits,
				"0"
			) +
			"." +
			extension
	);
}

function locations({
	root,
	profile,
}: {
	root: string;
	profile: SequenceFiles;
}) {
	const directory = path.join(
		root,
		profile.effectId,
		profile.packageHash,
		profile.directory
	);
	const names = sequenceNames({ profile });
	return { directory, names };
}

export async function isSequenceInstalled({
	root,
	profile,
}: {
	root: string;
	profile: SequenceFiles;
}) {
	const { directory, names } = locations({ root, profile });
	const entries = await readdir(directory, { withFileTypes: true }).catch(
		() => []
	);
	const installed = new Set(
		entries.filter((e) => e.isFile()).map((e) => e.name)
	);
	return names.every((name) => installed.has(name));
}

function screenProfile({
	profile,
}: {
	profile: SequencePreset;
}): SequencePreset | undefined {
	if (profile.overlay)
		return {
			...profile,
			...profile.overlay,
			blend: profile.overlay.blend ?? "overlay",
			overlay: undefined,
		};
	if (!profile.screenLayer) return;
	const { family, name, kind, effectId, resourceId, packageHash, category } =
		profile;
	return {
		family,
		name,
		kind,
		effectId,
		resourceId,
		packageHash,
		category,
		...profile.screenLayer,
		blend: "screen",
		slider: "",
		defaultValue: 0,
	};
}

export async function availableSequences(selection: EffectSelection = {}) {
	const root = qcutManagedEffectPackageRoot();
	if (!root) return new Set<string>();
	return checkProfiles({
		profiles: SEQUENCE_PRESETS,
		selection,
		check: async ({ profile }) => {
			const material = profile.lut ?? profile.underlay;
			if (material) {
				const file = path.join(
					root,
					profile.effectId,
					profile.packageHash,
					...material.segments
				);
				const stat = await lstat(file).catch(() => null);
				if (!stat?.isFile() || stat.size !== material.size) return;
			}
			const variants = profile.portrait
				? [profile, { ...profile, ...profile.portrait }]
				: [profile];
			for (const variant of profile.variants ?? [])
				variants.push({ ...profile, ...variant });
			const screen = screenProfile({ profile });
			if (screen) variants.push(screen);
			const available = await Promise.all(
				variants.map((item) => isSequenceInstalled({ root, profile: item }))
			);
			if (available.every(Boolean)) return profile.kind;
		},
	});
}

export async function loadVerifiedSequence({
	profile,
	signal,
}: {
	profile: SequenceFiles;
	signal: AbortSignal;
}) {
	signal.throwIfAborted();
	const root = qcutManagedEffectPackageRoot();
	if (!root) throw new Error("Missing local sequence cache.");
	const { directory, names } = locations({ root, profile });
	const files = names.map((name) => path.join(directory, name));
	const stats = await Promise.all(files.map((file) => lstat(file)));
	if (
		stats.some((stat) => !stat.isFile() || !stat.size) ||
		stats.reduce((total, stat) => total + stat.size, 0) !== profile.size
	)
		throw new Error("Incomplete image sequence.");
	signal.throwIfAborted();
	const bytes = await Promise.all(
		files.map((file) => readFile(file, { signal }))
	);
	signal.throwIfAborted();
	// Include frame boundaries and order in the aggregate digest.
	const digest = createHash("sha256");
	for (const data of bytes)
		digest.update(createHash("sha256").update(data).digest());
	if (digest.digest("hex") !== profile.sha256)
		throw new Error("Invalid image sequence digest.");
	return bytes;
}

interface LayerSettings {
	profile: SequencePreset;
	width: number;
	height: number;
	frameRate: number;
	value?: number;
	secondaryValue?: number;
	thirdValue?: number;
	signal: AbortSignal;
}
export async function prepareSequence({ ...settings }: LayerSettings) {
	const draw = await prepareSequenceLayer(settings);
	const screen = screenProfile(settings);
	if (!screen) return draw;
	const { width, height, frameRate, signal } = settings;
	const after = await prepareSequenceLayer({
		profile: screen,
		value: screen.slider ? settings.value : undefined,
		width,
		height,
		frameRate,
		signal,
	});
	return async (frame: Parameters<typeof draw>[0]) =>
		after({ ...frame, input: await draw(frame) });
}
async function prepareSequenceLayer({
	frameRate,
	profile: preset,
	width,
	height,
	value: amount,
	thirdValue,
	secondaryValue,
	signal,
}: LayerSettings) {
	const profile = selectSequenceTexture({ profile: preset, width, height });
	const opacityOnly = profile.slider === "effects_adjust_background_animation";
	const value = profile.slider === "effects_adjust_speed" ? amount : undefined;
	const bytes = await loadVerifiedSequence({ profile, signal });
	const material = await prepareSequenceMaterial({
		profile,
		width,
		height,
		secondaryValue,
		signal,
	});
	const resize = profile.secondarySlider === "effects_adjust_size";
	const opacity = resize
		? 1
		: profile.lut
			? thirdValue
			: (secondaryValue ?? profile.secondaryDefault);
	const compose = createSequenceBlend({
		profile,
		width,
		height,
		zoom: resize ? 2 * (secondaryValue ?? 0.5) : 1,
		hue: profile.slider === "effects_adjust_color" ? amount : undefined,
		secondaryValue: opacityOnly ? amount : opacity,
	});
	const canvas = createCanvas(profile.textureWidth, profile.textureHeight);
	const context = canvas.getContext("2d");
	let previous = -1;
	return async ({
		input,
		seconds,
		duration,
	}: {
		input: Uint8Array;
		seconds: number;
		duration?: number;
	}) => {
		signal.throwIfAborted();
		const time = profile.advanceByDelta
			? advancedSequenceTime({ seconds, frameRate })
			: seconds;
		const playTime = profile.ripple
			? time * (value === undefined ? 1 : 0.5 + 1.5 * Math.fround(value))
			: 0;
		if (profile.ripple && playTime >= profile.frames / profile.fps)
			return ripple({ input, width, height, time: playTime });
		const index = sequenceFrameIndex({
			profile,
			value,
			seconds: time,
			duration,
		});
		if (index !== previous) {
			const image = await loadImage(textureBytes({ png: bytes[index] }));
			signal.throwIfAborted();
			if (
				image.width !== profile.textureWidth ||
				image.height !== profile.textureHeight
			)
				throw new Error("Unexpected sequence texture dimensions.");
			context.clearRect(0, 0, canvas.width, canvas.height);
			context.drawImage(image, 0, 0);
			previous = index;
		}
		const base = profile.shake
			? shakeSequenceInput({ input, width, height, seconds })
			: input;
		const output = compose({
			input: material ? material({ input: base }) : base,
			frame: canvas.data(),
		});
		return profile.ripple
			? ripple({ input: output, width, height, time: playTime })
			: output;
	};
}
