import { execFile } from "node:child_process";
import {
	link,
	lstat,
	mkdir,
	mkdtemp,
	rename,
	rm,
	stat,
} from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs, promisify } from "node:util";
import { setFFmpegDebugLogging } from "../../electron/ffmpeg/constants";
import { getFFprobePath } from "../../electron/ffmpeg/paths";
import { ensureBeautyRuntime } from "../../electron/model-manager/beauty-runtime";
import { installedBeautyRoot } from "../../electron/model-manager/beauty-runtime-paths";
import { ensureFeature } from "../../electron/model-manager/manager";
import {
	type FilterLabMediaInfo,
	probeFilterLabMedia,
	startFilterLabFfmpeg,
} from "../../electron/native-pipeline/filters/filter-lab-media";
import { createSceneMaskSource } from "../../electron/qcut-independent-filter/scene-mask-source";
import type {
	SkinMaskFrame,
	SkinMaskSource,
} from "../../electron/qcut-independent-filter/skin-mask-source";

const usage = [
	"bun scripts/model-manager/scene-mask.ts <portrait|sky> <input> <output.png|output.mkv> [--offline] [--replace]",
	"PNG uses the first displayed frame. MKV writes a silent FFV1 mask per input frame at the average frame rate.",
	"White marks the selected pixels. Outputs are full-size 8-bit grayscale. Existing files require --replace.",
].join("\n");
const execute = promisify(execFile);

async function prepare({
	offline,
	signal,
}: {
	offline: boolean;
	signal: AbortSignal;
}) {
	if (process.platform !== "darwin")
		throw new Error("Managed filter runtimes require macOS.");
	signal.throwIfAborted();
	await ensureFeature({ feature: "filter-scenes", offline, signal });
	signal.throwIfAborted();
	// A slow environment check must not trigger reinstallation on an active volume.
	const existing = installedBeautyRoot({ environment: process.env });
	await ensureBeautyRuntime({
		engineRoot: path.resolve(
			import.meta.dir,
			"../../research/independent-beauty"
		),
		checkOnly: Boolean(existing),
		includeSkeleton: false,
		offline,
		signal,
	});
}

function pgm({ mask }: { mask: SkinMaskFrame }) {
	const { width, height, bytes, orientation } = mask;
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		width > 2048 ||
		height > 2048 ||
		!["top-left", "bottom-left"].includes(orientation) ||
		!(bytes instanceof Uint8Array) ||
		bytes.length !== width * height
	)
		throw new Error("Invalid scene mask.");
	const header = Buffer.from(`P5\n${width} ${height}\n255\n`);
	if (orientation === "top-left") return Buffer.concat([header, bytes]);
	const frame = Buffer.allocUnsafe(header.length + bytes.length);
	header.copy(frame);
	for (let y = 0; y < height; y++)
		frame.set(
			bytes.subarray(y * width, (y + 1) * width),
			header.length + (height - 1 - y) * width
		);
	return frame;
}

async function verify({
	file,
	expected,
	media,
	signal,
}: {
	file: string;
	expected: number;
	media: FilterLabMediaInfo;
	signal: AbortSignal;
}) {
	const { stdout } = await execute(
		await getFFprobePath(),
		[
			"-v",
			"error",
			"-count_frames",
			"-select_streams",
			"v:0",
			"-show_entries",
			"stream=width,height,pix_fmt,nb_read_frames",
			"-of",
			"json",
			file,
		],
		{ signal }
	);
	const stream = JSON.parse(stdout).streams?.[0] as
		| {
				width?: number;
				height?: number;
				pix_fmt?: string;
				nb_read_frames?: string;
		  }
		| undefined;
	if (
		!expected ||
		stream?.width !== media.width ||
		stream.height !== media.height ||
		stream.pix_fmt !== "gray" ||
		Number(stream.nb_read_frames) !== expected
	)
		throw new Error(
			"Decoded mask dimensions, pixel format or frame count did not match."
		);
}

async function render({
	kind,
	input,
	file,
	image,
	media,
	controller,
}: {
	kind: "portrait" | "sky";
	input: string;
	file: string;
	image: boolean;
	media: FilterLabMediaInfo;
	controller: AbortController;
}) {
	const { signal } = controller;
	const rate = image ? 1 : media.frameRate;
	if (!Number.isFinite(rate) || rate <= 0)
		throw new Error("Video frame rate is missing.");
	const scale = Math.min(
		1,
		4096 / Math.max(media.width, media.height),
		Math.sqrt((1920 * 1080) / (media.width * media.height))
	);
	const width = Math.max(1, Math.floor(media.width * scale));
	const height = Math.max(1, Math.floor(media.height * scale));
	const frameBytes = width * height * 4;
	const source: SkinMaskSource =
		kind === "sky"
			? createSceneMaskSource({ kind: "sky", short: 320 })
			: createSceneMaskSource({ kind: "portrait", short: 360 });
	let count = 0;
	let disposal: Promise<void> | undefined;
	const close = () => (disposal ??= source.dispose());
	const onAbort = () => {
		void close().catch(() => {});
	};
	signal.addEventListener("abort", onAbort, { once: true });
	async function* masks(chunks: AsyncIterable<Buffer>) {
		let used = 0;
		const rgba = Buffer.allocUnsafe(frameBytes);
		for await (const chunk of chunks) {
			let offset = 0;
			while (offset < chunk.length) {
				signal.throwIfAborted();
				const take = Math.min(frameBytes - used, chunk.length - offset);
				chunk.copy(rgba, used, offset, offset + take);
				used += take;
				offset += take;
				if (used !== frameBytes) continue;
				// Yield serially so the next frame cannot race the tracking state.
				yield source
					.render({
						resourceId: kind,
						version: "filter-scenes",
						intensity: 100,
						width,
						height,
						rgba,
						sourceKey: input,
						timestampSeconds: count / rate,
					})
					.then((mask) => pgm({ mask }));
				count++;
				used = 0;
			}
		}
		if (used || count === 0)
			throw new Error("FFmpeg returned incomplete or empty image data.");
	}
	try {
		signal.throwIfAborted();
		const decoder = startFilterLabFfmpeg({
			signal,
			args: [
				"-xerror",
				"-i",
				input,
				"-map",
				"0:v:0",
				"-an",
				"-vf",
				`scale=${width}:${height}`,
				"-vsync",
				"0",
				...(image ? ["-frames:v", "1"] : []),
				"-pix_fmt",
				"rgba",
				"-f",
				"rawvideo",
				"pipe:1",
			],
		});
		decoder.process.stdin.end();
		const encoder = startFilterLabFfmpeg({
			signal,
			args: [
				"-xerror",
				"-f",
				"image2pipe",
				"-framerate",
				String(rate),
				"-codec:v",
				"pgm",
				"-i",
				"pipe:0",
				"-vf",
				`scale=${media.width}:${media.height}:flags=bilinear,setsar=1`,
				"-an",
				"-pix_fmt",
				"gray",
				...(image
					? ["-frames:v", "1", "-c:v", "png", "-f", "image2", "-update", "1"]
					: ["-c:v", "ffv1", "-level", "3"]),
				file,
			],
		});
		encoder.process.stdout.resume();
		await Promise.all([
			decoder.completion,
			encoder.completion,
			pipeline(decoder.process.stdout, masks, encoder.process.stdin, {
				signal,
			}),
		]);
		return count;
	} catch (error) {
		controller.abort();
		throw error;
	} finally {
		signal.removeEventListener("abort", onAbort);
		await close();
	}
}

async function run({
	args,
	controller,
}: {
	args: string[];
	controller: AbortController;
}) {
	const { positionals, values } = parseArgs({
		args,
		options: {
			help: { type: "boolean" },
			offline: { type: "boolean" },
			replace: { type: "boolean" },
		},
		allowPositionals: true,
		strict: true,
	});
	if (values.help) return console.log(usage);
	const [kind, src, dst] = positionals;
	if (
		positionals.length !== 3 ||
		(kind !== "sky" && kind !== "portrait") ||
		!src ||
		!dst
	)
		throw new Error(usage);
	const input = path.resolve(src),
		output = path.resolve(dst);
	const suffix = path.extname(output).toLowerCase();
	if (![".mkv", ".png"].includes(suffix)) throw new Error(usage);
	const fileInfo = await stat(input);
	if (!fileInfo.isFile()) throw new Error("Input must be a file.");
	const existing = await lstat(output).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== "ENOENT") throw error;
		return null;
	});
	if (
		existing &&
		(!existing.isFile() ||
			(fileInfo.ino === existing.ino && fileInfo.dev === existing.dev))
	)
		throw new Error("Unsafe destination or same file as input.");
	if (existing && !values.replace)
		throw new Error(
			"Output already exists. Use --replace to replace after verification."
		);
	const { signal } = controller;
	const media = await probeFilterLabMedia({ filePath: input, signal });
	await prepare({ offline: Boolean(values.offline), signal });
	signal.throwIfAborted();
	const parent = path.dirname(output);
	await mkdir(parent, { recursive: true });
	const temp = await mkdtemp(path.join(parent, ".qcut-mask-"));
	const file = path.join(temp, `mask${suffix}`);
	try {
		const image = suffix === ".png";
		const frames = await render({
			kind,
			input,
			file,
			image,
			media,
			controller,
		});
		await verify({ file, expected: frames, media, signal });
		signal.throwIfAborted();
		if (values.replace) await rename(file, output);
		else await link(file, output);
		console.log(
			JSON.stringify({
				kind,
				output,
				width: media.width,
				height: media.height,
				frames,
				frameRate: image ? null : media.frameRate,
				format: image ? "png" : "ffv1",
				pixelFormat: "gray",
			})
		);
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	setFFmpegDebugLogging({ enabled: false });
	const controller = new AbortController();
	const cancel = () => {
		process.exitCode = 130;
		controller.abort();
	};
	process.once("SIGINT", cancel);
	process.once("SIGTERM", cancel);
	run({ args: process.argv.slice(2), controller })
		.catch((error: unknown) => {
			if (process.exitCode !== 130) process.exitCode = 1;
			console.error(
				process.exitCode === 130
					? "Scene mask cancelled."
					: error instanceof Error
						? error.message
						: "Scene mask failed."
			);
		})
		.finally(() => {
			process.removeListener("SIGINT", cancel);
			process.removeListener("SIGTERM", cancel);
		});
}
