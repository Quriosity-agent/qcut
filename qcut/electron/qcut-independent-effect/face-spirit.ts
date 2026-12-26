import { pairedPlanes } from "./eye-planes.js";
import {
	projectFacePlane,
	storedFaceCamera,
	rotate,
	type Basis,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { seekFaceTime } from "./seek-face.js";
import { streamIndex } from "./seek-stream.js";

const firstRotation: Basis = [
	[0.981312, -0.066648, 0.180512],
	[0.069174, 0.997575, -0.007725],
	[-0.17956, 0.020068, 0.983542],
];

export function counterRotation({ axes: [a, b, c] }: { axes: Basis }): Basis {
	// The scene negates the previous Y-X-Z Euler components in place.
	const r = rotate({
		x: -Math.atan2(a[1], b[1]),
		y: Math.asin(Math.max(-1, Math.min(1, c[1]))),
		z: -Math.atan2(c[0], c[2]),
	});
	return [r[1], r[2], r[0]].map(([z, x, y]) => [x, y, z]) as Basis;
}

export function spiritClock({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	const time = seekFaceTime({ seconds }) * (0.5 + 1.5 * speed);
	const shift = Math.min(1, Math.exp((time * 0.5 - 0.67) * 10));
	return {
		shift,
		index: streamIndex({ seconds: time, fps: 30, frames: 30, hold: true }),
	};
}

export function spiritMaterial({
	graph,
	width,
	height,
	controls,
	shaders,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	controls: number[];
	shaders: Buffer[];
}) {
	const [speed, intensity, sticker] = controls;
	let local = firstRotation;
	let rows = Array<number>(18).fill(0);
	const ghosts = graph.stage({
		inputs: { leftGhost: -1, rightGhost: -2 },
		uniforms: { strength: sticker },
		samples: [{ name: "planes", width: 3, count: 6, sample: () => rows }],
		source: layerShader({
			body: `
 uniform sampler2D leftGhost,rightGhost;
 uniform float strength;
 ${pairedPlanes}
 vec4 straight(vec4 premul){
  if(premul.a<=0.)return vec4(0.);
  return vec4(clamp(premul.rgb/premul.a,0.,1.),premul.a*strength);
 }
 void main(){
  pixel=straight(projectedImage(leftGhost,0))+straight(projectedImage(rightGhost,3));
 }`,
		}),
	});
	const silhouette = graph.stage({
		inputs: { inputTexture: 0, mattingTexture: -3 },
		source: fragment({ bytes: shaders[2] }),
		uniforms: { grayIntensity: 0.108, exposure: 1.079 },
	});
	graph.stage({
		inputs: { inputTexture: 0, soulTexture: silhouette, ghostTexture: ghosts },
		source: fragment({ bytes: shaders[1], replace: { shift: "qClock.x" } }),
		uniforms: { alpha: intensity * 0.25, blendMode: 0 },
		clock: ({ seconds }) => [spiritClock({ seconds, speed }).shift],
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		if (sample?.camera) {
			const camera = storedFaceCamera({ matrix: sample.camera });
			rows = [-1.2, 2].flatMap(
				(x) =>
					projectFacePlane({
						camera,
						width,
						height,
						strip: { width: 720, height: 1280 },
						placement: { offset: [x, -0.4, 1], scale: [6.7, 6.7], local },
					}).rows
			);
			local = counterRotation(camera);
		} else rows = Array<number>(18).fill(0);
		const { index } = spiritClock({ seconds, speed });
		return [index, index];
	};
}
