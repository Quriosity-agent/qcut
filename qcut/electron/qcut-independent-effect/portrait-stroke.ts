import { createContourReader, type MatteContour } from "./matte-contours.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	portraitStampScale,
	spriteStream,
	type StrokeOptions,
} from "./contour-sprites.js";
import { chalkGraph } from "./portrait-chalk.js";
import { chantGraph } from "./portrait-chant.js";
import { inkGraph } from "./portrait-ink.js";
import type { PORTRAIT_STROKES } from "./portrait-stroke-presets.js";

export function chasePositions({
	contour,
	maskWidth,
	maskHeight,
	slots,
	seconds,
	speed,
	range,
	intensity,
}: {
	contour?: MatteContour;
	maskWidth: number;
	maskHeight: number;
	slots: Float32Array;
	seconds: number;
	speed: number;
	range: number;
	intensity: number;
}) {
	if (!contour) return 0;
	const { points } = contour;
	// The material omits the final sample even on open-looking contours.
	const n = points.length / 2 - 1;
	if (n <= 0) return 0;
	const extent = n * range;
	const count = Math.min(Math.floor(extent), Math.floor(slots.length / 4));
	const head = seconds * speed + n * 0.8;
	const wrap = ({ index }: { index: number }) => (((index % n) + n) % n) * 2;
	let x = 0;
	let y = 0;
	for (let k = -3; k <= 3; k++) {
		const at = wrap({ index: Math.floor(head) + k });
		x += points[at];
		y += points[at + 1];
	}
	for (let j = 1; j <= count; j++) {
		const front = wrap({ index: Math.floor(head - j - 3) });
		const back = wrap({ index: Math.floor(head - j + 4) });
		x += points[front] - points[back];
		y += points[front + 1] - points[back + 1];
		const i = (j - 1) * 4;
		slots[i] = (Math.fround(x / 7 + 0.5) / maskWidth) * 2 - 1;
		slots[i + 1] = 1 - (Math.fround(y / 7 + 0.5) / maskHeight) * 2;
		slots[i + 2] =
			(j > extent - 70 ? (extent - j) / 70 : Math.min(1, j / 70)) * intensity;
	}
	return count;
}

export function chaseFade({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) {
	const t = Math.round(seconds * 1e6) / 1e6;
	const left = Math.max(2.8, duration) - t;
	if (left < 0.5) {
		const opacity = Math.max(0, 2 * left);
		return [opacity, opacity];
	}
	return [Math.min(1, t / 0.5), Math.min(1, t / 0.75)];
}

function chaseGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	shaders,
}: StrokeOptions) {
	const graph = layerGraph({ width, height });
	const reader = createContourReader({ width: maskWidth, height: maskHeight });
	const data = spriteStream({
		capacity: 16384,
		varyings: "out float strength;",
		vertexBody: `
  strength=data.z;
  gl_Position=vec4(data.xy+corner*.5*qClock.yz,0.,1.);`,
	});
	const [
		intensity = 0.85,
		thickness = 0.15,
		span = 0.33,
		rate = 0.33,
		background = 0.25,
		hue = 0,
	] = values;
	const ratio = width / height;
	const size = portraitStampScale({ size: 0.01 + 0.1 * thickness, ratio });
	const speed = 50 * (5 * rate + 0.5);
	const range = 0.1 + 0.7 * span;
	let count = 0;
	const light = graph.stage({
		geometry: data.geometry,
		depthClear: "particles",
		vertex: data.vertex,
		source: `#version 410 core
 in vec2 vUv;
 in float strength;
 out vec4 pixel;
 void main(){
  float disc=1.-smoothstep(.45,.5,distance(vUv,vec2(.5)));
  pixel=vec4(vec3(1.),strength*disc);
 }`,
		inputs: { positions: -2 },
		uniforms: {},
		clock: () => [count, size, size * ratio],
	});
	function blur({ texture, blurSize }: { texture: number; blurSize: number }) {
		let src = texture;
		for (const index of [0, 3]) {
			src = graph.stage({
				source: fragment({ bytes: shaders[index] }),
				inputs: { inputImageTexture: src },
				uniforms: { inputWidth: 720, inputHeight: 1280, blurSize },
			});
		}
		return src;
	}
	const soft = blur({ texture: light, blurSize: 0.45 });
	const bloom = blur({ texture: soft, blurSize: 3 });
	graph.stage({
		source: fragment({
			bytes: shaders[1],
			replace: { intensity1: "qClock.x", intensity2: "qClock.y" },
		}).replace("#define uv1 vUv", "#define uv1 vec2(vUv.x,1.-vUv.y)"),
		inputs: { u_albedo: 0, light: soft, blurTex: bloom, mask: -1 },
		uniforms: { intensity3: background, hue },
		clock: chaseFade,
	});
	return {
		...graph,
		data,
		update({ bytes, seconds }: { bytes: Uint8Array; seconds: number }) {
			count = chasePositions({
				contour: reader({ bytes })[0],
				maskWidth,
				maskHeight,
				slots: data.slots,
				seconds: Math.round(seconds * 1e6) / 1e6,
				speed,
				range,
				intensity,
			});
		},
	};
}

export function strokeGraph(
	options: StrokeOptions & { profile: (typeof PORTRAIT_STROKES)[number] }
) {
	if (options.profile.layout === "chant") return chantGraph(options);
	if (options.profile.layout === "chalk") return chalkGraph(options);
	return options.profile.layout === "ink"
		? inkGraph(options)
		: chaseGraph(options);
}
