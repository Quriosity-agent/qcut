import { portraitStreak, streakSamples } from "./portrait-streak.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { portraitSeconds, type PortraitPassOptions } from "./portrait-pass.js";

export function driftClock({
	seconds,
	duration,
	intensity,
	speed,
}: {
	seconds: number;
	duration: number;
	intensity: number;
	speed: number;
}) {
	const end = Math.max(2.8, duration);
	const time = portraitSeconds({ seconds });
	const fade = 0.9 * (1 - speed);
	let intensityScale = 1;
	if (2 * fade + 0.5 <= end) {
		if (time <= fade) intensityScale = time / Math.max(0.001, fade);
		if (time >= end - fade)
			intensityScale = (end - time) / Math.max(0.001, fade);
	}
	const opacity = intensityScale * intensity;
	const { count: samples, step } = streakSamples({ intensity: opacity });
	return [time, opacity, samples, step, Math.ceil(step), 3 * opacity, 0];
}
function maskSource({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes });
	return source
		.replace("#define v_uv0 vUv", "#define v_uv0 vec2(vUv.x,1.-vUv.y)")
		.replace(
			/varying vec2 v_uv\[SAMPLES\];/,
			`uniform vec2 radius;
vec2 offsetAt(int i){
 float a=float(i)*.7853981634;
 return v_uv0+radius*vec2(cos(a),sin(a));
}`
		)
		.replace("v_uv[i]", "offsetAt(i)");
}
export function driftGraph({
	width,
	height,
	values,
	shaders,
}: PortraitPassOptions) {
	const graph = layerGraph({ width, height });
	const [rotate = 0.5, intensity = 1, speed = 1] = values;
	const angle = (rotate - 0.5) * 2 * Math.PI;
	const diagonal = Math.hypot(width, height);
	const square = { width: Math.floor(diagonal), height: Math.floor(diagonal) };
	const clock = ({ seconds, duration }: FrameTime) =>
		driftClock({ seconds, duration, intensity, speed });
	const body = portraitStreak({
		graph,
		width,
		angle,
		maskShader: shaders[6],
		firstShader: shaders[0],
		secondShader: shaders[7],
		control: { mode: "rotated", square: square.width, clock },
	});
	const composite = graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: { u_src: body, inputTex: 0 },
		uniforms: {},
	});
	function rotation({
		input,
		inverse = false,
		scale = 1,
	}: {
		input: number;
		inverse?: boolean;
		scale?: number;
	}) {
		const source = fragment({ bytes: shaders[1] }).replace(
			"#define v_uv vUv",
			`
uniform vec2 inSize,outSize;
uniform float theta;
vec2 rotateUV(vec2 uv){
 vec2 d=(uv-.5)*outSize;
 float c=cos(theta),s=sin(theta);
 return vec2(dot(vec2(c,s),d),dot(vec2(-s,c),d))/inSize+.5;
}
#define v_uv rotateUV(vUv)`
		);
		const dim = Math.max(1, Math.floor(diagonal * scale));
		const original = [width, height],
			rotated = [diagonal, diagonal];
		return graph.stage({
			...(inverse ? {} : { width: dim, height: dim }),
			source,
			inputs: { u_tex: input },
			uniforms: {
				theta: inverse ? angle : -angle,
				inSize: inverse ? rotated : original,
				outSize: inverse ? original : rotated,
			},
		});
	}
	const aligned = rotation({ input: composite });
	const r = (Math.min(width, height) * 100) / 720;
	const broad = graph.stage({
		source: maskSource({ bytes: shaders[3] }),
		inputs: { u_tex: -1 },
		uniforms: { radius: [r / width, r / height] },
	});
	const mask = rotation({ input: broad, scale: 0.5 });
	const motion = graph.stage({
		...square,
		source: fragment({
			bytes: shaders[2],
			replace: { u_TimeStamp: "qClock.x", blurStep: "qExtra.yz" },
		}),
		inputs: { u_base: aligned, u_mask: mask },
		uniforms: {
			imageWidth: square.width,
			imageHeight: square.height,
			uScanLineJitter_x: 0,
			uScanLineJitter_y: 0,
			uHorizontalShake: 0,
		},
		clock,
	});
	rotation({ input: motion, inverse: true });
	return graph;
}
