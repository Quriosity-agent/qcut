import type { WarpProfile } from "./warp-asset.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	faceGeometry,
	surfacePacket,
	crowdSurface,
	singleFaceIndices,
} from "./tint-surface.js";
import {
	type EffectAsset,
	readEffectAssets,
	decodeEffectImage,
} from "./texture-asset.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { fillSticker, blendFill } from "./face-fill.js";
import { faceLayer, transformFaceLayer } from "./face-layer.js";
import { softGlow } from "./layer-soft-glow.js";
import { contrastUniforms } from "./layer-contrast.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

export type WarpOverlay = {
	scripts: readonly EffectAsset[];
	shaders: readonly EffectAsset[];
	image: EffectAsset & { width: number; height: number };
} & ({ layout: "weathered" } | { layout: "bruise"; mesh: EffectAsset });

export async function overlayAssets({
	profile,
	signal,
}: {
	profile: WarpProfile;
	signal?: AbortSignal;
}) {
	const spec = profile.overlay;
	if (!spec) return;
	const { scripts, shaders, image } = spec;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			...scripts,
			image,
			...shaders,
			...(spec.layout === "bruise" ? [spec.mesh] : []),
		],
	});
	if (!files) return;
	const [bytes, ...materials] = files.slice(scripts.length);
	const mesh = spec.layout === "bruise" ? materials.pop() : undefined;
	if (materials.length !== (mesh ? 2 : 8))
		throw new Error("Incomplete warp overlay.");
	return { bytes, materials, mesh, width: image.width, height: image.height };
}
export function warpControls({
	profile,
	values,
}: {
	profile: WarpProfile;
	values: readonly (number | undefined)[];
}) {
	const controls = [
		values[0] ?? profile.defaultValue ?? 0.5,
		values[1] ?? profile.secondaryDefault ?? 0.5,
		values[2] ?? profile.extraControls?.[0]?.defaultValue ?? 0.5,
	].map(Math.fround);
	if (controls.some((v) => !Number.isFinite(v) || v < 0 || v > 1))
		throw new RangeError("Invalid warp controls.");
	const [opacity, size, alpha] = controls;
	return {
		gain:
			(profile.overlay?.layout === "bruise" ? size : opacity) * profile.gain,
		opacity,
		size,
		alpha,
	};
}
export async function addWarpOverlay({
	assets,
	graph,
	width,
	height,
	base,
	controls,
	signal,
}: {
	assets: NonNullable<Awaited<ReturnType<typeof overlayAssets>>>;
	graph: LayerGraph;
	width: number;
	height: number;
	base: number;
	controls: ReturnType<typeof warpControls>;
	signal: AbortSignal;
}) {
	const texture = { width: assets.width, height: assets.height };
	const image = await decodeEffectImage({
		bytes: assets.bytes,
		pixels: assets.width * assets.height,
		signal,
	});
	const { mesh, materials } = assets;
	const surface = { graph, width, height };
	let current: FacePropSample | null = null;
	const empty = Buffer.alloc(crowdSurface.width * 4);
	const repeatFirst = !!mesh && singleFaceIndices({ bytes: mesh });
	if (mesh) {
		const [mask, layer] = materials;
		premultiplyRgba({ pixels: [image], rounding: "byte" });
		const front = fillSticker({
			...surface,
			mask,
			texture: -3,
			geometry: faceGeometry({ bytes: mesh, crowd: true }),
		});
		transformFaceLayer({
			...surface,
			layer,
			front,
			base,
			alpha: controls.opacity,
			clock: () => [width / height, 0, 0, 1, 0, 0],
		});
	} else {
		const [sprite, vertex, contrast, layer, ...glow] = materials;
		premultiplyRgba({ pixels: [image], rounding: "floor" });
		const background = softGlow({
			...surface,
			layer: base,
			materials: glow,
			threshold: 0.9,
			quality: 0.5,
			amount: 50,
			exposure: 1,
		});
		const sticker = faceLayer({
			...surface,
			current: () => current,
			vertex,
			fragment: sprite,
			texture: -2,
			size: [texture.width, texture.height],
			scale: 5.8 * controls.size,
			offset: [-2 / 15, -1 / 9, 1],
			opacity: 1.74 * controls.alpha,
		});
		const front = graph.stage({
			source: fragment({ bytes: contrast }),
			inputs: { u_inputTexture: sticker },
			uniforms: contrastUniforms({ intensity: 2, pivot: 1 }),
		});
		blendFill({ graph, layer, front, base: background });
	}
	return {
		texture,
		image,
		surfaces: mesh ? [crowdSurface] : [],
		next({ sample }: { sample: FacePropSample | null }) {
			current = sample;
			return mesh
				? [
						Buffer.from([1]),
						sample?.points.length
							? surfacePacket({ sample, crowd: true, repeatFirst })
							: empty,
					]
				: [];
		},
	};
}
