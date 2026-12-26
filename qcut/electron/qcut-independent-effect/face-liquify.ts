import { sceneFxaa } from "./scene-fxaa.js";
import { liquifyOverlay } from "./liquify-overlay.js";
import { scenePlanes } from "./scene-sticker.js";
import { openTextureSequences } from "./seek-stream.js";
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
	const shared = {
		graph,
		width,
		height,
		indices: assets.indices,
		triples: assets.triples,
	};
	const pass = liquifyPass({ ...shared, actions: assets.actions });
	const dual = assets.secondary
		? liquifyPass({
				...shared,
				actions: assets.secondary,
				source: pass.output,
				surface: -2,
			})
		: undefined;
	const stages = dual ? [pass, dual] : [pass];
	const original = dual?.output ?? pass.output;
	const layout = streams
		? liquifyOverlay({ profile, width, height })
		: undefined;
	const artwork = streams
		? scenePlanes({
				graph,
				count: streams.textures.length,
				images: streams.textures.length,
				start: stages.length,
				original,
			})
		: undefined;
	if (artwork) sceneFxaa({ graph, source: artwork.output, width, height });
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
				...stages.map(() => liquifySurface),
				...(stretch ? [stretch.texture] : []),
				...(streams?.textures ?? []),
			],
		},
		pixels: graph.geometry,
		bypass: () => !(artwork && started) && !!faceAbsent?.(),
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			started ||= !!sample;
			const packets = stages.flatMap((stage) => [
				Buffer.from([1]),
				stage.encode({ sample }),
			]);
			if (stretch) packets.push(Buffer.from([1]), stretch.encode({ sample }));
			const frame = layout?.({ sample, seconds });
			if (frame) artwork?.update(frame);
			const timing = graph.timing({ seconds, duration, time: seconds });
			if (!streams) return [timing, ...packets];
			const [, ...textures] = await streams.prepare({
				timing,
				seconds,
				indices: frame?.indices,
			});
			return [timing, ...packets, ...textures];
		},
	});
}
