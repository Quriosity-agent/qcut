import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { doodleAtlas, doodleSheet } from "./doodle-atlas.js";
import { doodleClock } from "./doodle-clock.js";
import { doodleLayers } from "./doodle-layers.js";
import { openDoodleStream, doodlePoints } from "./doodle-stream.js";
import { layerGraph } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { DOODLE } from "./portrait-doodle-preset.js";

export async function openDoodle({
	width,
	height,
	maskWidth,
	maskHeight,
	readMask,
	shaders,
	values,
	file,
	signal,
	pixels,
}: {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	readMask: () => SkinMaskFrame;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	file: string;
	signal: AbortSignal;
	pixels: Buffer[];
}) {
	if (
		shaders.length !== DOODLE.shaders.length ||
		pixels.length !== DOODLE.images.length
	)
		throw new Error("Missing doodle materials.");
	const graph = layerGraph({ width, height });
	const at = doodleClock({ values });
	const atlas = doodleAtlas({ signal });
	const update = doodleLayers({
		width,
		height,
		maskWidth,
		maskHeight,
		graph,
		shaders,
		slots: atlas.slots,
	});
	const layout = openDoodleStream({
		width,
		height,
		maskWidth,
		maskHeight,
		signal,
	});
	try {
		const worker = openFrameWorker({
			file,
			width,
			height,
			pixels: [...pixels, ...graph.geometry],
			signal,
			material: {
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				textures: [
					...DOODLE.images.map(({ width, height }) => ({ width, height })),
					{ width: doodlePoints, height: 1, stream: true },
					doodleSheet,
				],
			},
			prepare: async ({ input, seconds, duration }) => {
				const stamp = at({ seconds });
				const shapes = await layout.read({ input, mask: readMask(), stamp });
				const sheet = await atlas.prepare({ stamp, items: shapes.items });
				update({ time: stamp, layout: shapes });
				return [
					graph.timing({ seconds, duration, time: seconds }),
					Buffer.of(1),
					shapes.points,
					...sheet,
				];
			},
		});
		return {
			...worker,
			async close() {
				await Promise.all([worker.close(), layout.close()]);
			},
		};
	} catch (error) {
		await layout.close();
		throw error;
	}
}
