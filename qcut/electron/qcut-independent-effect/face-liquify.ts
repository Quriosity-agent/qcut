import { stretchPass } from "./stretch-pass.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { liquifyAssets, type LiquifyProfile } from "./liquify-assets.js";
import { liquifyPass, liquifySurface } from "./liquify-pass.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { EffectSession } from "./session.js";

export async function openLiquify({
	profile,
	width,
	height,
	signal,
	faceAbsent,
	readFace,
}: {
	profile: LiquifyProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		liquifyAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing or invalid face liquify assets.");
	const graph = layerGraph({ width, height });
	const pass = liquifyPass({ graph, width, height, ...assets });
	const stretch = assets.stretch
		? stretchPass({
				graph,
				width,
				height,
				source: pass.output,
				rig: assets.stretch,
			})
		: undefined;
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: stretch ? [liquifySurface, stretch.texture] : [liquifySurface],
		},
		pixels: graph.geometry,
		bypass: () => !!faceAbsent?.(),
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const packed = pass.encode({ sample });
			const stretched = stretch?.encode({ sample });
			return [
				graph.timing({ seconds, duration, time: seconds }),
				Buffer.from([1]),
				packed,
				...(stretched ? [Buffer.from([1]), stretched] : []),
			];
		},
	});
}
