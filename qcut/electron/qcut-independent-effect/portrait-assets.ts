import { segmentPaths } from "./segment-stream.js";
import { doodlePaths } from "./doodle-stream.js";
import { motionPaths } from "./motion-stream.js";
import { depthPaths } from "./depth-stream.js";
import { cameraCube, cameraSkinBackend } from "./camera-skin.js";
import { paperCutImages } from "./portrait-paper-cut.js";
import { warpAssets } from "./warp-asset.js";
import { hasLayerClips } from "./layer-video.js";
import { hasTextureSequences } from "./seek-stream.js";
import { readEffectAsset, readEffectAssets } from "./texture-asset.js";
import { reversalImages } from "./portrait-reversal.js";
import type { PORTRAIT_PROFILES } from "./portrait-presets.js";
export type Portrait = (typeof PORTRAIT_PROFILES)[number];

export async function portraitMaterial({
	profile,
	signal,
	canvas,
}: {
	profile: Portrait;
	canvas?: { width: number; height: number };
	signal?: AbortSignal;
}) {
	if ("requiresSkin" in profile && profile.requiresSkin && !cameraSkinBackend())
		return null;
	if (
		profile.kind === "portrait-light-scan" &&
		!segmentPaths({ mode: "light-depth" })
	)
		return null;
	if (
		profile.kind === "portrait-relight" &&
		!segmentPaths({ mode: "light-normal" })
	)
		return null;
	if (profile.kind === "portrait-parsing" && !segmentPaths({ mode: "parsing" }))
		return null;
	if (profile.kind === "portrait-doodle" && !doodlePaths()) return null;
	if (
		profile.kind === "portrait-ixus" &&
		(!segmentPaths({ mode: "scene-normal" }) ||
			!segmentPaths({ mode: "hair-compact" }))
	)
		return null;
	if (profile.kind === "motion-echo" && !motionPaths()) return null;
	if (profile.kind === "portrait-depth" && !depthPaths()) return null;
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
	const images =
		profile.kind === "portrait-camera" &&
		profile.layout === "reversal" &&
		canvas
			? reversalImages({ ...canvas, images: profile.images })
			: profile.kind === "portrait-lumi" &&
					profile.layout === "paper-cut" &&
					canvas
				? paperCutImages({ ...canvas, images: profile.images })
				: profile.kind === "aura"
					? [{ ...profile.noise, width: 125, height: 125 }]
					: "images" in profile
						? profile.images
						: [];
	const [
		script,
		shaders,
		pixels,
		sequences,
		validClips,
		timeline,
		controller,
		mesh,
		poses,
		cubeFiles,
		warp,
	] = await Promise.all([
		load(profile.script),
		Promise.all(profile.shaders.map(load)),
		Promise.all(images.map(load)),
		"streams" in profile ? hasTextureSequences({ profile }) : true,
		"clips" in profile ? hasLayerClips({ profile }) : true,
		"timeline" in profile && profile.kind === "body-trail"
			? load(profile.timeline)
			: true,
		"controller" in profile ? load(profile.controller) : true,
		"mesh" in profile ? load(profile.mesh) : undefined,
		"poses" in profile
			? readEffectAssets({ profile, assets: profile.poses, signal })
			: undefined,
		"cubes" in profile
			? readEffectAssets({ profile, signal, assets: profile.cubes })
			: [],
		"warp" in profile
			? warpAssets({
					profile: { ...profile.warp, effectId, packageHash },
					signal,
				})
			: undefined,
	]);
	if (
		!cubeFiles ||
		warp === null ||
		mesh === null ||
		("poses" in profile && !poses) ||
		!validClips ||
		!timeline ||
		!controller ||
		!sequences ||
		!script ||
		!shaders.every((b) => b !== null) ||
		!pixels.every((b) => b !== null)
	)
		return null;
	return {
		script,
		controller: controller === true ? undefined : controller,
		mesh,
		poses,
		warp,
		shaders,
		cubes: cubeFiles.map((bytes) => cameraCube({ bytes })),
		pixels,
		textures: images.map(({ width, height }) => ({ width, height })),
	};
}
