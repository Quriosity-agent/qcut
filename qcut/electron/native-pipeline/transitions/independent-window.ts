import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { IndependentPreset } from "./independent-presets.js";
import {
	prepareIndependentRuntime,
	renderIndependentFrames,
} from "./independent-runtime.js";
import { countRawFrames } from "./transition-media.js";

// Only the working copy of a decoded timeline may be patched. A new cut
// must see the preceding result, including overlapping transition windows.
export async function renderIndependentWindow({
	preset,
	workingCopy,
	width,
	height,
	cutFrame,
	frames,
	frameCount,
	signal,
}: {
	preset: IndependentPreset;
	workingCopy: string;
	width: number;
	height: number;
	cutFrame: number;
	frames: number;
	frameCount: number;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const start = cutFrame - Math.floor(frames / 2);
	const end = start + frames;
	if (
		!Number.isSafeInteger(cutFrame) ||
		!Number.isSafeInteger(frames) ||
		frames < 2 ||
		start < 0 ||
		end > frameCount
	) {
		throw new Error(
			`Transition ${preset.id} does not fit the timeline at frame ${cutFrame}.`
		);
	}
	const frameBytes = width * height * 4;
	const { binary } = await prepareIndependentRuntime({ signal });
	const directory = await mkdtemp(path.join(path.dirname(workingCopy), "cut-"));
	const inputA = path.join(directory, "a.rgba");
	const inputB = path.join(directory, "b.rgba");
	const output = path.join(directory, "joined.rgba");
	function extract({
		first,
		limit,
		file,
	}: {
		first: number;
		limit: number;
		file: string;
	}) {
		return pipeline(
			createReadStream(workingCopy, {
				start: first * frameBytes,
				end: limit * frameBytes - 1,
			}),
			createWriteStream(file, { flags: "wx" }),
			{ signal }
		);
	}
	try {
		const parts = await Promise.allSettled([
			extract({ first: start, limit: cutFrame, file: inputA }),
			extract({ first: cutFrame, limit: end, file: inputB }),
		]);
		for (const part of parts) if (part.status === "rejected") throw part.reason;
		await renderIndependentFrames({
			binary,
			preset,
			inputA,
			inputB,
			output,
			width,
			height,
			frames,
			signal,
		});
		const count = await countRawFrames({ rawPath: output, width, height });
		if (count !== frames)
			throw new Error(
				`Expected ${frames} frames in the transition window, got ${count}.`
			);
		await pipeline(
			createReadStream(output),
			createWriteStream(workingCopy, {
				flags: "r+",
				start: start * frameBytes,
			}),
			{ signal }
		);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}
