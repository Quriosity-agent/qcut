import type { FacePropSample } from "./face-prop-transform.js";
import type { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import type { LumiFaceProfile } from "./lumi-face-profile.js";
import { openTextureSequences } from "./seek-stream.js";
import { openLayerClips } from "./layer-video.js";
import { warpAssets } from "./warp-asset.js";
export function spriteWarp({
	profile,
	signal,
}: {
	profile: LumiFaceProfile;
	signal?: AbortSignal;
}) {
	if (!profile.warp) return;
	return warpAssets({
		profile: {
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			...profile.warp,
		},
		signal,
	});
}

export function packedMatte({
	sample,
	length,
}: {
	sample: FacePropSample | null;
	length: number;
}) {
	const result = Buffer.alloc(length * 4);
	if (!sample) return result;
	const { matte } = sample;
	if (!matte || matte.byteLength !== length)
		throw new RangeError("Missing or invalid face prop matte.");
	for (let i = 0; i < length; i++) result[i * 4] = matte[i];
	return result;
}

export async function openSpriteStreams({
	profile,
	width,
	height,
	speed,
	signal,
}: {
	profile: LumiFaceProfile | (typeof FACE_PROP_PROFILES)[number];
	width: number;
	height: number;
	speed: number;
	signal: AbortSignal;
}) {
	if (profile.kind !== "lumi-face" || !profile.clip) {
		const sequences = await openTextureSequences({
			profile,
			width,
			height,
			speed,
			signal,
		});
		if (!sequences) throw new Error("Missing face prop textures.");
		return { ...sequences, close: undefined };
	}
	const video = await openLayerClips({
		profile,
		clips: [profile.clip],
		signal,
	});
	return {
		textures: video.textures,
		close: video.close,
		async prepare({
			timing,
			indices,
		}: {
			timing: Buffer;
			indices?: readonly number[];
			seconds: number;
		}) {
			if (indices?.length !== 1) throw new Error("Missing face clip frame.");
			const update = await video.prepare({ indices: [indices[0]] });
			update.commit();
			return [timing, ...update.packets];
		},
	};
}
