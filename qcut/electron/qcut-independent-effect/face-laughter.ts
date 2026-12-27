import type { Basis } from "./face-prop-transform.js";
import {
	facePlanes,
	localFaceUV,
	type CaptureFrame,
	type CaptureOptions,
} from "./face-capture.js";
import { layerShader } from "./layer-composition.js";
import { reverseFaceTilt } from "./seek-face.js";
import { streamIndex } from "./seek-stream.js";

const slots = 3;
// The first seek sees the authored child rotations before a tracked pose has arrived.
const initial: readonly Basis[] = [
	[
		[0.8570092, 0.2434229, 0.4541811],
		[-0.206603, 0.9697624, -0.129908],
		[-0.4720704, 0.0174972, 0.8813872],
	],
	[
		[0.99947634, 0.03097502, 0.00935871],
		[-0.02969382, 0.99291048, -0.11509585],
		[-0.01285746, 0.11475769, 0.9933103],
	],
	[
		[0.99312377, -0.10165378, 0.05806628],
		[0.10997462, 0.98013404, -0.16505407],
		[-0.04013437, 0.17030494, 0.98457375],
	],
];

export function laughterIndex({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	return streamIndex({
		seconds,
		fps: 24,
		frames: 16,
		speed: speed === undefined ? 1 : 0.5 + 1.5 * Math.fround(speed),
	});
}

export function laughterPlanes({
	width,
	height,
	controls: [, size, rise],
}: Pick<CaptureOptions, "width" | "height" | "controls">) {
	const scale = size + 0.5;
	const shift = 0.7 * (rise - 0.5) * scale;
	let previous = [...initial];
	let time = -1;
	return ({ sample, seconds }: CaptureFrame) => {
		if (seconds < time) previous = [...initial];
		time = seconds;
		return facePlanes({
			slots,
			sample,
			width,
			height,
			strip: { width: 480, height: 385 },
			layout: ({ slot, axes }) => {
				const local = previous[slot];
				previous[slot] = reverseFaceTilt({ previous: axes });
				return {
					offset: [-0.3, -1.6, -0.8],
					scale: [7, 6.6],
					local,
					size: scale,
					shift: [0, shift],
				};
			},
		});
	};
}

export function laughterMaterial({
	graph,
	controls,
	width,
	height,
	speed,
}: CaptureOptions & { speed?: number }) {
	const project = laughterPlanes({ controls, width, height });
	let rows = Array<number>(slots * 9).fill(0);
	let index = 0;
	// The intermediate layer applies source alpha to all four channels, including its own opacity.
	graph.stage({
		inputs: { base: 0, first: -1, rest: -2, portrait: -3 },
		uniforms: {},
		samples: [
			{ name: "planes", width: 3, count: slots * 3, sample: () => rows },
		],
		clock: () => [index],
		source: layerShader({
			body: `
uniform sampler2D base,first,rest,portrait;
${localFaceUV({ slots })}
void drawText(int row, inout vec4 layer){
 vec2 uv;
 if(!faceUV(row,uv))return;
 vec4 art=qClock.x==0.?texture(first,uv):texture(rest,uv);
 float head=texture(portrait,vec2(vUv.x,1.-vUv.y)).r;
 float alpha=art.a*(1.-head*(1.-smoothstep(.35,.5,uv.y)));
 layer=mix(layer,vec4(art.rgb,alpha),alpha);
}
void main(){
 pixel=texture(base,vUv);
 vec4 layer=vec4(0.);
 for(int row=0;row<${slots * 3};row+=3)drawText(row,layer);
 pixel.rgb=layer.rgb+pixel.rgb*(1.-layer.a);
}`,
		}),
	});
	return (frame: CaptureFrame) => {
		index = laughterIndex({ seconds: frame.seconds, speed });
		rows = project(frame);
		// Only the opening frame is 384 x 308. Keep each stream at its native resolution.
		return [0, Math.max(0, index - 1)];
	};
}
