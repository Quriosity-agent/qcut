import { spiritMaterial } from "./face-spirit.js";
import { openTextureSequences } from "./seek-stream.js";
import { packedMatte } from "./face-sprite-stream.js";
import { negativeMaterial } from "./face-negative.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { decodeLayerPng } from "./rgba-texture.js";
import type { SeekFaceProfile } from "./seek-face.js";
import type { EffectSession } from "./session.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";

interface PanelImage extends EffectAsset {
	width: number;
	height: number;
}
export interface PanelProfile extends Omit<SeekFaceProfile, "rig" | "kind"> {
	kind: "face-panel";
	layout: "negative" | "spirit";
	script: EffectAsset;
	images: readonly PanelImage[];
	shaders: readonly EffectAsset[];
}
export async function panelAssets({
	profile,
	signal,
}: {
	profile: PanelProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [profile.script, ...profile.shaders, ...profile.images],
	});
	if (!files) return;
	const offset = profile.shaders.length + 1;
	return { shaders: files.slice(1, offset), images: files.slice(offset) };
}
export async function openPanel({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
	faceAbsent,
	matteWidth,
	matteHeight,
}: {
	profile: PanelProfile;
	width: number;
	height: number;
	matteWidth: number;
	matteHeight: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
	faceAbsent?: () => boolean;
}): Promise<EffectSession> {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		panelAssets({ profile, signal }),
		profile.streams.length
			? openTextureSequences({ profile, width, height, signal })
			: undefined,
	]);
	if (!assets) throw new Error("Missing or invalid face panel assets.");
	const controls = [
		profile.defaultValue,
		profile.secondaryDefault,
		...(profile.extraControls ?? []).map((v) => v.defaultValue),
	].map((v, i) => values[i] ?? v ?? 0);
	const graph = layerGraph({ width, height });
	const spirit = profile.layout === "spirit";
	if (spirit && (streams?.textures.length !== 2 || assets.shaders.length !== 4))
		throw new Error("Expected a pair of spirit sequences.");
	if (!spirit && (assets.images.length !== 4 || assets.shaders.length !== 1))
		throw new Error("Expected four negative lookups.");
	const update = spirit
		? spiritMaterial({
				graph,
				width,
				height,
				controls,
				shaders: assets.shaders,
			})
		: negativeMaterial({ graph, width, height, controls });
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((png, i) =>
			decodeLayerPng({ png, ...textures[i], signal })
		)
	);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels,
		bypass: spirit ? undefined : faceAbsent,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [
				...textures,
				...(streams?.textures ?? []),
				...(profile.requiresMatte
					? [{ width: matteWidth, height: matteHeight, stream: true }]
					: []),
			],
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const indices = update({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const packets = streams
				? await streams.prepare({ seconds, indices, timing })
				: [timing];
			if (profile.requiresMatte)
				packets.push(
					Buffer.from([1]),
					packedMatte({ sample, length: matteWidth * matteHeight })
				);
			return packets;
		},
	});
}
