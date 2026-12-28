import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { openFrameWorker } from "./lumi-session.js";
import { maskStream } from "./portrait-mask-stream.js";
import { IXUS } from "./portrait-ixus-preset.js";
import { ixusGraph, type IxusMaterial } from "./portrait-ixus.js";
import { openSegmentStream } from "./segment-stream.js";

export async function openIxus(
	options: IxusMaterial & {
		maskWidth: number;
		maskHeight: number;
		file: string;
		pixels: Buffer[];
		signal: AbortSignal;
		readMask: () => SkinMaskFrame;
	}
) {
	const {
		file,
		width,
		height,
		maskWidth,
		maskHeight,
		pixels,
		signal,
		readMask,
	} = options;
	const graph = ixusGraph(options);
	const mask = maskStream({
		width: maskWidth,
		height: maskHeight,
		orientation: "top-left",
	});
	const streams: ReturnType<typeof openSegmentStream>[] = [];
	const closeStreams = () =>
		Promise.all(streams.map((stream) => stream.close()));
	try {
		for (const mode of ["scene-normal", "hair-compact"] as const)
			streams.push(openSegmentStream({ mode, width, height, signal }));
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal,
			pixels,
			material: {
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				textures: [
					...streams.map((stream) => stream.texture),
					mask.texture,
					...IXUS.images.map(({ width, height }) => ({ width, height })),
				],
			},
			prepare: async ({ input, seconds, duration }) => {
				mask.update({ mask: readMask() });
				const frames = await Promise.all(
					streams.map((stream) => stream.prepare({ input }))
				);
				return [
					graph.timing({ seconds, duration, time: seconds }),
					...[...frames, mask.data].flatMap((frame) => [Buffer.of(1), frame]),
				];
			},
		});
		return {
			...worker,
			async close() {
				await Promise.all([worker.close(), closeStreams()]);
			},
		};
	} catch (error) {
		await closeStreams();
		throw error;
	}
}
