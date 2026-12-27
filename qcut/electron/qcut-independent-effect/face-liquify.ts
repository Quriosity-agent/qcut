import { heartMaterial } from "./heart-material.js";
import { contourPass, contourTexture } from "./panel-contour.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { liquifyOverlay } from "./liquify-overlay.js";
import { scenePlanes } from "./scene-sticker.js";
import { openTextureSequences } from "./seek-stream.js";
import { stretchPass } from "./stretch-pass.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	actionStride,
	liquifyAssets,
	type LiquifyProfile,
} from "./liquify-assets.js";
import { liquifyPass, liquifySurface } from "./liquify-pass.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { EffectSession } from "./session.js";

export function scaledLiquifyActions({
	actions,
	strength,
}: {
	actions: Float32Array;
	strength: number;
}) {
	if (!Number.isFinite(strength) || strength < 0 || strength > 1)
		throw new RangeError("Invalid liquify strength.");
	if (strength === 1) return actions;
	const result = actions.slice();
	for (let k = actionStride - 1; k < result.length; k += actionStride)
		result[k] *= strength;
	return result;
}
export async function openLiquify({
	strength = 1,
	profile,
	width,
	height,
	signal,
	faceAbsent,
	readFace,
}: {
	profile: LiquifyProfile;
	strength?: number;
	width: number;
	height: number;
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		liquifyAssets({ profile, signal }),
		profile.overlay
			? openTextureSequences({ profile, width, height, signal })
			: undefined,
	]);
	if (!assets || (profile.overlay && !streams))
		throw new Error("Missing or invalid face liquify assets.");
	const graph = layerGraph({ width, height });
	const contour = assets.contour
		? contourPass({
				graph,
				width,
				height,
				indices: assets.contour,
				surface: -3,
			})
		: undefined;
	const slots: 2 | 3 = contour ? 3 : 2;
	const shared = {
		slots,
		graph,
		width,
		height,
		indices: assets.indices,
		triples: assets.triples,
	};
	const pass = liquifyPass({
		...shared,
		actions: scaledLiquifyActions({ actions: assets.actions, strength }),
		source: contour?.output,
	});
	const dual = assets.secondary
		? liquifyPass({
				...shared,
				actions: scaledLiquifyActions({ actions: assets.secondary, strength }),
				source: pass.output,
				surface: -2,
			})
		: undefined;
	const stages = dual ? [pass, dual] : [pass];
	const original = dual?.output ?? pass.output;
	const hearts = assets.heart
		? heartMaterial({
				graph,
				original,
				art: -1 - stages.length,
				rig: assets.heart,
				width,
				height,
			})
		: undefined;
	const layout =
		streams && !hearts ? liquifyOverlay({ profile, width, height }) : undefined;
	const artwork =
		streams && !hearts
			? scenePlanes({
					graph,
					count: contour ? 3 : streams.textures.length,
					after: contour ? "paint(art0,3,1.);paint(art0,6,1.);" : "",
					images: streams.textures.length,
					start: stages.length + Number(!!contour),
					original,
				})
			: undefined;
	if (artwork && !contour)
		sceneFxaa({ graph, source: artwork.output, width, height });
	let started = false;
	const stretch = assets.stretch
		? stretchPass({
				graph,
				width,
				height,
				source: original,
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
			textures: [
				...stages.map(() => ({ ...liquifySurface, height: slots * 2 })),
				...(contour ? [contourTexture] : []),
				...(stretch ? [stretch.texture] : []),
				...(streams?.textures ?? []),
			],
		},
		pixels: graph.geometry,
		bypass: ({ seconds }) => {
			const skip = !((artwork || hearts) && started) && !!faceAbsent?.();
			// Startup runs once even if the first visible face enters on a later frame.
			if (skip) hearts?.({ sample: null, seconds });
			return skip;
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			started ||= !!sample;
			const packets = stages.flatMap((stage) => [
				Buffer.from([1]),
				stage.encode({ sample }),
			]);
			if (contour) packets.push(Buffer.from([1]), contour.encode({ sample }));
			if (stretch) packets.push(Buffer.from([1]), stretch.encode({ sample }));
			const frame = layout?.({ sample, seconds });
			if (frame) artwork?.update(frame);
			const indices = hearts?.({ sample, seconds }) ?? frame?.indices;
			const timing = graph.timing({ seconds, duration, time: seconds });
			if (!streams) return [timing, ...packets];
			const [, ...textures] = await streams.prepare({
				timing,
				seconds,
				indices,
			});
			return [timing, ...packets, ...textures];
		},
	});
}
