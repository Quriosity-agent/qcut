import { faceLayer, transformFaceLayer } from "./face-layer.js";
import { blendFill } from "./face-fill.js";
import { portraitCutout } from "./portrait-cutout.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import { directionPass } from "./layer-blur.js";
import type { LayerGraph } from "./layer-composition.js";

export function stoneMaterial({
	graph,
	width,
	height,
	shaders,
	controls,
	animation,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: Buffer[];
	controls: number[];
	animation: Buffer;
}) {
	if (shaders.length !== 6 || controls.length !== 2)
		throw new Error("Incomplete stone material.");
	const [sprite, vertex, crop, matting, layer, blur] = shaders;
	const [size, alpha] = controls.map(Math.fround);
	const aspect = width / height;
	const channel = layerAnimation({ animation, subdivisions: 10 });
	const tracks = [
		"LumiAnimSeqLoadAndCrop_11703",
		"LumiAnimSeqFace_106",
		"LumiAnimSeqFace_105",
	].map((name) => channel({ name: name + "-effect0#seqTime#number" }));
	const position = channel({ name: "LumiLayer_11705-trs#position#vector" });
	const intensity = channel({
		name: "LumiDirectionalBlurs_101-effect0#blurIntensity#number",
	});
	let time = 0;
	let face: FacePropSample | null = null;
	const surface = { graph, width, height };
	const plane = {
		...surface,
		current: () => face,
		fragment: sprite,
		vertex,
		sequence: true,
		scale: 8,
	};
	const wipe = graph.stage({
		source: fragment({ bytes: crop }),
		inputs: { u_seqTexture: -1 },
		uniforms: {
			u_yFlip: 1,
			u_scale: [size * 2, size * 2],
			u_ScreenParams: screenParams({ width, height }),
			u_seqTexSize: [500, 500],
			u_cropType: 1,
			u_edgeType: 3,
			u_opacity: alpha * 2,
		},
	});
	const mask = {
		...surface,
		maskTexture: -4,
		bytes: matting,
		threshold: 0.1,
		feather: 0,
	};
	const portrait = portraitCutout(mask);
	const silhouette = portraitCutout({
		...mask,
		maskOnly: true,
		maskAlpha: true,
		color: [0, 0, 0],
	});
	const shadow = transformFaceLayer({
		...surface,
		layer,
		front: silhouette,
		alpha: 0.5,
		clock: () => [aspect, 0, 0, 1, (position({ time }) / 360 - 1) * aspect, 0],
	});
	const actor = blendFill({ graph, layer, front: portrait, base: shadow });
	const stone = blendFill({
		graph,
		layer,
		front: wipe,
		base: actor,
		matte: portrait,
		mode: 11,
	});
	const backing = transformFaceLayer({
		...surface,
		layer,
		front: stone,
		base: 0,
		clock: () => [aspect, 0, 0, 1, aspect / 180, 0],
	});
	const skin = faceLayer({
		...plane,
		texture: -2,
		size: [500, 500],
		offset: [-4 / 9, -143 / 90, 1],
	});
	const cracks = faceLayer({
		...plane,
		texture: -3,
		size: [500, 500],
		offset: [53 / 30, 194 / 45, 1],
		pivot: [0, 1],
		angle: () => (-322 * Math.PI) / 180,
	});
	const base = blendFill({ graph, layer, front: skin, base: backing });
	const merged = blendFill({ graph, layer, front: cracks, base, matte: stone });
	directionPass({
		...surface,
		layer: merged,
		amount: () => intensity({ time }),
		angle: 90,
		bytes: blur,
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		face = sample;
		// The authored decimal and 71/24 wrap to opposite ends at exact microsecond boundaries.
		time = (Math.round(seconds * 1e6) * 1e-6) % 2.95833333333333;
		return tracks.map(
			(track) => Math.floor(Math.fround(track({ time }) + 1 / 48) * 24) % 72
		);
	};
}
