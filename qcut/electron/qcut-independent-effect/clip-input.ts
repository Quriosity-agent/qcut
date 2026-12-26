import path from "node:path";
import { effectDecodeFilter } from "../jianying-effect/media-args.js";
import { MULTI_INPUT_PRESETS } from "./multi-input-presets.js";

const MAX_PACKET_BYTES = 384 * 1024 * 1024;
const STILLS = new Set([
	".png",
	".jpg",
	".jpeg",
	".webp",
	".bmp",
	".tif",
	".tiff",
	".avif",
	".heic",
	".heif",
]);
interface ClipInputs {
	definition: { effectId: string; packageHash: string };
	inputPath: string;
	effectInputs?: readonly string[];
	width: number;
	height: number;
	frameRate: number;
	first: number;
	end: number;
}

export function templateInputCount({
	effectId,
	packageHash,
}: ClipInputs["definition"]) {
	return MULTI_INPUT_PRESETS.find(
		(preset) =>
			preset.effectId === effectId && preset.packageHash === packageHash
	)?.count;
}

function sourceFilter({
	file,
	primary,
	filter,
	first,
	end,
}: Pick<ClipInputs, "first" | "end"> & {
	file: string;
	primary: boolean;
	filter: string;
}) {
	const still = STILLS.has(path.extname(file).toLowerCase());
	// A one-frame still can disappear when its demuxer rate exceeds the output fps.
	const scaled = still
		? `trim=end_frame=1,tpad=stop_mode=clone:stop=-1,${filter}`
		: filter;
	if (primary) return still ? `${scaled},trim=end_frame=${end}` : scaled;
	// Secondary time zero is the first effect frame. Only the primary controls clip length.
	return `${scaled},trim=end_frame=${end - first},tpad=start=${first}:start_mode=clone:stop=-1:stop_mode=clone`;
}

export function effectClipInputs({
	definition,
	inputPath,
	effectInputs = [],
	width,
	height,
	frameRate,
	first,
	end,
}: ClipInputs) {
	const count = templateInputCount(definition) ?? 1;
	if (effectInputs.length >= count)
		throw new Error(
			`This effect accepts at most ${count - 1} additional inputs.`
		);
	if (effectInputs.some((p) => !p.trim()))
		throw new Error("Empty effect input path.");
	const sources = [inputPath, ...new Set(effectInputs)];
	const planeBytes = width * height * 4;
	const frameBytes = planeBytes * sources.length;
	if (
		!Number.isSafeInteger(frameBytes) ||
		frameBytes < 1 ||
		frameBytes > MAX_PACKET_BYTES
	) {
		throw new RangeError(
			"Effect inputs exceed the frame memory limit. Reduce output dimensions or input count."
		);
	}
	const filter = effectDecodeFilter({ fps: frameRate, width, height });
	const filters = sources.map((file, index) =>
		sourceFilter({ file, primary: index === 0, first, end, filter })
	);
	const args = ["-xerror"];
	if (sources.length === 1) {
		args.push("-i", inputPath, "-map", "0:v:0", "-an", "-vf", filters[0]);
	} else {
		args.push("-filter_complex_threads", "1");
		for (const file of sources) args.push("-threads", "1", "-i", file);
		const rows = filters.map((chain, i) => `[${i}:v:0]${chain}[p${i}]`);
		const planes = filters.map((_, i) => `[p${i}]`).join("");
		rows.push(`${planes}vstack=inputs=${sources.length}:shortest=1[packed]`);
		args.push(
			"-filter_complex",
			rows.join(";"),
			"-map",
			"[packed]",
			"-an",
			"-threads",
			"1"
		);
	}
	args.push("-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1");
	const indices = Array.from({ length: count }, (_, i) => {
		const file = effectInputs[i - 1];
		return file ? sources.indexOf(file, 1) : 0;
	});
	return {
		args,
		frameBytes,
		planeBytes,
		unpack({ rgba }: { rgba: Buffer }) {
			if (rgba.byteLength !== frameBytes)
				throw new Error("Incomplete effect input planes.");
			if (sources.length === 1) return { input: rgba };
			const planes = sources.map((_, i) =>
				rgba.subarray(i * planeBytes, (i + 1) * planeBytes)
			);
			return { input: planes[0], slots: indices.map((index) => planes[index]) };
		},
	};
}
