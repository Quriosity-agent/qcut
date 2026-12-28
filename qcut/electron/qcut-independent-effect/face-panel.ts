import { viewfinderMaterial, decodeViewfinder } from "./face-viewfinder.js";
import { openMultiCamera } from "./face-multicam.js";
import { openTornPaper } from "./face-torn-paper.js";
import { openCameraZoom } from "./face-zoom.js";
import { openPhoto } from "./face-photo.js";
import { blurBarMaterial } from "./face-blur-bar.js";
import { mosaicMaterial } from "./face-mosaic.js";
import { laughterMaterial } from "./face-laughter.js";
import { focusPlateMaterial } from "./face-focus-plate.js";
import { stoneMaterial } from "./face-stone.js";
import { shadowMaterial } from "./face-shadow.js";
import { mouthMaterial } from "./landmark-sprite.js";
import { rippleMaterial } from "./face-ripple.js";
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
	layout:
		| "viewfinder"
		| "multicam"
		| "paper"
		| "camera-zoom"
		| "photo"
		| "negative"
		| "spirit"
		| "ripple"
		| "mouth"
		| "shadow"
		| "focus-plate"
		| "stone"
		| "laughter"
		| "blur-bar"
		| "mosaic";
	script: EffectAsset;
	scripts?: readonly EffectAsset[];
	cube?: EffectAsset;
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
		assets: [
			profile.script,
			...profile.shaders,
			...profile.images,
			...(profile.scripts ?? []),
			...(profile.cube ? [profile.cube] : []),
		],
	});
	if (!files) return;
	const offset = profile.shaders.length + 1;
	return {
		animation: files[0],
		cube: profile.cube ? files.at(-1) : undefined,
		shaders: files.slice(1, offset),
		images: files.slice(offset, offset + profile.images.length),
	};
}
export function panelSettings({
	profile,
	values,
}: {
	profile: PanelProfile;
	values: readonly (number | undefined)[];
}) {
	const controls = [
		profile.defaultValue,
		profile.secondaryDefault,
		...(profile.extraControls ?? []).map((v) => v.defaultValue),
	].map((v, i) => values[i] ?? v ?? 0);
	// Omitting an adjustment event leaves the authored material settings intact.
	if (profile.layout === "laughter") {
		controls[2] = values[2] ?? 0.5 + Math.fround(0.3) / 0.7;
	}
	if (profile.layout === "blur-bar") {
		controls[1] = values[1] ?? 0.5;
		controls[4] = values[4] ?? 0.9;
	}
	const active =
		profile.layout !== "mosaic" ||
		(values[0] !== undefined && values[1] !== undefined);
	return { controls, active };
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
	frameRate,
}: {
	profile: PanelProfile;
	width: number;
	height: number;
	matteWidth: number;
	matteHeight: number;
	frameRate: number;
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
	if (profile.layout === "multicam") {
		if (!streams) throw new Error("Missing multi-camera streams.");
		return openMultiCamera({
			file,
			assets,
			width,
			height,
			signal,
			values,
			readFace,
			streams,
		});
	}
	if (profile.layout === "paper") {
		if (!streams) throw new Error("Missing paper streams.");
		return openTornPaper({
			file,
			assets,
			width,
			height,
			signal,
			values,
			readFace,
			streams,
		});
	}
	if (profile.layout === "camera-zoom")
		return openCameraZoom({
			file,
			assets,
			profile,
			width,
			height,
			signal,
			values,
			readFace,
		});
	if (profile.layout === "photo")
		return openPhoto({
			file,
			assets,
			profile,
			width,
			height,
			signal,
			values,
			readFace,
		});
	const { controls, active } = panelSettings({ profile, values });
	const graph = layerGraph({ width, height });
	const spirit = profile.layout === "spirit";
	const update = (() => {
		const options = { graph, width, height, controls, shaders: assets.shaders };
		switch (profile.layout) {
			case "viewfinder":
				if (streams?.textures.length !== 2 || assets.images.length !== 9)
					throw new Error("Missing viewfinder textures.");
				return viewfinderMaterial(options);
			case "laughter":
				if (
					!profile.requiresMatte ||
					streams?.textures.length !== 2 ||
					assets.shaders.length !== 1
				)
					throw new Error("Expected a split laughter strip.");
				return laughterMaterial({ ...options, speed: values[0] });
			case "blur-bar":
				return blurBarMaterial(options);
			case "mosaic":
				return mosaicMaterial(options);
			case "focus-plate":
				if (assets.images.length !== 1)
					throw new Error("Missing focus aperture.");
				return focusPlateMaterial(options);
			case "stone":
				if (
					!profile.requiresMatte ||
					streams?.textures.length !== 3 ||
					assets.images.length !== 0
				)
					throw new Error("Expected three stone textures.");
				return stoneMaterial({ ...options, animation: assets.animation });
			case "spirit":
				if (streams?.textures.length !== 2 || assets.shaders.length !== 4)
					throw new Error("Expected a pair of spirit sequences.");
				return spiritMaterial(options);
			case "negative":
				if (assets.images.length !== 4 || assets.shaders.length !== 1)
					throw new Error("Expected four negative lookups.");
				return negativeMaterial(options);
			case "shadow":
				if (streams?.textures.length !== 1 || assets.shaders.length !== 3)
					throw new Error("Expected a shadow animation.");
				return shadowMaterial({ ...options, frameRate });
			case "mouth":
				if (streams?.textures.length !== 1)
					throw new Error("Expected a mouth animation.");
				return mouthMaterial(options);
			case "ripple":
				if (assets.shaders.length !== 2)
					throw new Error("Expected a two-pass ripple.");
				return rippleMaterial(options);
		}
	})();
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((png, i) =>
			profile.layout === "viewfinder"
				? decodeViewfinder({ png, ...textures[i], signal })
				: decodeLayerPng({ png, ...textures[i], signal })
		)
	);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...pixels, ...graph.geometry],
		bypass: active
			? spirit ||
				profile.layout === "viewfinder" ||
				profile.layout === "focus-plate" ||
				profile.layout === "stone" ||
				profile.layout === "shadow" ||
				profile.layout === "blur-bar" ||
				profile.layout === "laughter"
				? undefined
				: faceAbsent
			: () => true,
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
