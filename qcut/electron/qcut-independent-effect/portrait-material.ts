import { portraitEdgeGraph } from "./portrait-edge.js";
import { portraitOverlayGraph } from "./portrait-overlay.js";
import { hasTextureSequences, openTextureSequences } from "./seek-stream.js";
import { auraGraph } from "./aura-graph.js";
import { instantBlurGraph } from "./instant-blur.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { PORTRAIT_PROFILES } from "./portrait-presets.js";
import { historyStep } from "./seek-graph.js";
import { readEffectAsset, decodeEffectImage } from "./texture-asset.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
type Portrait = (typeof PORTRAIT_PROFILES)[number];

export async function portraitMaterial({
	profile,
	signal,
}: {
	profile: Portrait;
	signal?: AbortSignal;
}) {
	const { effectId, packageHash } = profile;
	const load = ({
		segments,
		size,
		sha256,
	}: {
		segments: readonly string[];
		size: number;
		sha256: string;
	}) =>
		readEffectAsset({
			effectId,
			packageHash,
			segments: [...segments],
			size,
			sha256,
			signal,
		});
	const [script, shaders, noise, sequences] = await Promise.all([
		load(profile.script),
		Promise.all(profile.shaders.map(load)),
		profile.kind === "aura" ? load(profile.noise) : undefined,
		"streams" in profile ? hasTextureSequences({ profile }) : true,
	]);
	if (
		!sequences ||
		!script ||
		noise === null ||
		!shaders.every((b) => b !== null)
	)
		return null;
	return { script, shaders, noise };
}

export async function openPortrait({
	profile,
	width,
	height,
	values,
	signal,
	frameRate,
	first,
	readMask,
}: {
	profile: Portrait;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	frameRate: number;
	first: SkinMaskFrame;
	readMask: () => SkinMaskFrame;
}) {
	const [assets, file] = await Promise.all([
		portraitMaterial({ profile, signal }),
		lumiBinary(),
	]);
	if (!assets) throw new Error("Missing or invalid portrait effect material.");
	const { width: maskWidth, height: maskHeight } = first;
	const options = {
		width,
		height,
		maskWidth,
		maskHeight,
		values,
		shaders: assets.shaders,
		script: assets.script,
	};
	const noise = { width: 125, height: 125 };
	const aura =
		profile.kind === "aura"
			? auraGraph({
					...options,
					noiseWidth: noise.width,
					noiseHeight: noise.height,
				})
			: undefined;
	const overlay =
		"streams" in profile
			? portraitOverlayGraph({ ...options, profile, frameRate })
			: undefined;
	const streams =
		"streams" in profile
			? await openTextureSequences({ profile, width, height, signal })
			: undefined;
	if (overlay && !streams) throw new Error("Missing portrait animation.");
	const graph =
		aura ??
		overlay ??
		(profile.kind === "rgb-outline" || profile.kind === "backdrop-trail"
			? portraitEdgeGraph({ ...options, kind: profile.kind })
			: instantBlurGraph(options));
	const pixels = assets.noise
		? [
				await decodeEffectImage({
					bytes: assets.noise,
					pixels: noise.width * noise.height,
					signal,
				}),
			]
		: [];
	const step = historyStep({ frameRate });
	const plane = Buffer.alloc(maskWidth * maskHeight * 4);
	const expanded = new Uint32Array(
		plane.buffer,
		plane.byteOffset,
		plane.length / 4
	);
	return openFrameWorker({
		width,
		height,
		signal,
		file,
		pixels: [...pixels, ...graph.geometry],
		material: {
			textures: [
				{ width: maskWidth, height: maskHeight, stream: true },
				...(assets.noise ? [noise] : []),
				...(streams?.textures ?? []),
			],
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			...(aura ? { history: aura.history } : {}),
		},
		prepare: async ({ seconds, duration }) => {
			const mask = readMask();
			if (
				mask.orientation !== "top-left" ||
				mask.width !== maskWidth ||
				mask.height !== maskHeight ||
				mask.bytes.length !== expanded.length
			)
				throw new Error("Unexpected portrait matte layout.");
			for (let i = 0; i < expanded.length; i++)
				expanded[i] = mask.bytes[i] * 0x01010101;
			const stamp = { seconds, duration };
			const change = step(stamp);
			const clock = aura
				? [aura.historyTiming({ ...stamp, change }), Buffer.of(change)]
				: [graph.timing({ ...stamp, time: seconds })];
			const chunks = [...clock, Buffer.of(1), plane];
			if (!overlay || !streams) return chunks;
			const updates = await streams.prepare({
				seconds,
				timing: clock[0],
				indices: [overlay.at(stamp).index],
			});
			return [...chunks, ...updates.slice(1)];
		},
	});
}
