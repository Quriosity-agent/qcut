import {
	faceLayer,
	transformFaceLayer,
	type TrackedLayer,
} from "./face-layer.js";
import { blendFill } from "./face-fill.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { layerAnimation } from "./layer-animation.js";

export function lionFrames({
	animation,
	speed,
}: {
	animation: Buffer;
	speed: number;
}) {
	const channel = layerAnimation({ animation, subdivisions: 10 });
	const tracks = ["LumiAnimSeqFace_78", "LumiAnimSeqLoadAndCrop_307"].map(
		(name) => channel({ name: name + "-effect0#seqTime#number" })
	);
	const rate = 0.5 + 1.5 * speed;
	return ({ seconds }: { seconds: number }) => {
		const time = (Math.round(seconds * 1e6) * 1e-6 * rate) % 3;
		return tracks.map((track) =>
			Math.floor(Math.fround(track({ time }) + 1 / 60) * 30)
		);
	};
}

export function lionLayers({
	controls,
	shaders,
	animation,
	...surface
}: TrackedLayer & {
	controls: number[];
	shaders: Buffer[];
	animation: Buffer;
}) {
	if (controls.length !== 4 || shaders.length !== 4)
		throw new Error("Incomplete lion layers.");
	const { width, height, graph } = surface;
	const [sprite, vertex, crop, layer] = shaders;
	const [, size, horizontal, vertical] = controls.map(Math.fround);
	// The intermediate pink fill has zero authored alpha, including its blur.
	const ratio = width / height;
	const scale = Math.fround(1.02051646788489);
	const zoom = [ratio * scale, 0, 0, scale];
	const base = transformFaceLayer({
		...surface,
		layer,
		front: 0,
		clock: () => [...zoom, 0, 0],
	});
	const head = faceLayer({
		...surface,
		vertex,
		fragment: sprite,
		texture: -3,
		size: [666, 666],
		sequence: true,
		scale: 8.2 * size,
		pivot: [0.48085585585586, 0.276],
		offset: [
			8 * (0.47635135135135 * 2 * horizontal - 0.5),
			8 * (0.5 - 0.256 * 2 * vertical),
			1,
		],
	});
	const portrait = transformFaceLayer({
		...surface,
		layer,
		front: head,
		base,
		clock: () => [...zoom, -ratio / 444, 0.036],
	});
	const decoration = graph.stage({
		source: fragment({ bytes: crop }),
		inputs: { u_seqTexture: -4 },
		uniforms: {
			u_yFlip: 1,
			u_scale: [1, 1],
			u_ScreenParams: screenParams({ width, height }),
			u_seqTexSize: [400, 400],
			u_cropType: 1,
			u_edgeType: 0,
			u_opacity: 1,
		},
	});
	blendFill({ graph, layer, front: decoration, base: portrait });
	return lionFrames({ animation, speed: controls[0] });
}
