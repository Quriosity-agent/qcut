import { analogShutdown } from "./layer-pulse-shutdown.js";
import { cutaway } from "./layer-pulse-cut.js";
import { openRepeat } from "./layer-pulse-repeat.js";
import {
	fragment,
	historyStep,
	materialStages,
	openGraphSession,
	type GraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_PULSE_SEEK_PRESETS } from "./layer-pulse-seek-presets.js";
export type PulseSeekKind = (typeof LAYER_PULSE_SEEK_PRESETS)[number]["kind"];
export function isPulseSeek(kind: string): kind is PulseSeekKind {
	return LAYER_PULSE_SEEK_PRESETS.some((p) => p.kind === kind);
}
interface Settings {
	kind: PulseSeekKind;
	values: readonly (number | undefined)[];
	frameRate: number;
}
export interface PulseSeekMaterial extends Settings {
	width: number;
	height: number;
	shaders: Buffer[];
	animation?: Buffer | null;
}
// The last two source-over draws each store RGBA8. Keep both rounding boundaries
// for translucent input and avoid sampling the shutter altogether on opaque video.
function phantomFinish({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes }).replace(
		/void\s+main\s*\(/,
		"void phantomColor("
	);
	return (
		source +
		`
uniform sampler2D shutter;
vec4 stored(vec4 c){return roundEven(clamp(c,0.,1.)*255.)*(1./255.);}
void main(){
 phantomColor();
 if(pixel.a>=1.)return;
 vec4 layer=stored(pixel);
 vec4 composed=stored(layer+texture(shutter,vUv)*(1.-layer.a));
 pixel=composed+texture(u_base,vUv)*(1.-composed.a);
}`
	);
}
// The feedback capture runs before the next blur, holding the previous cycle through both frames.
function phantom({
	width,
	height,
	frameRate,
	values,
	shaders: [gray, angular, radial, mix, gradient, filter, blend],
}: PulseSeekMaterial) {
	const [intensity = 0.5, color = 0, blur = 0.1, rate = 1] = values;
	const passes: Stage[] = [
		{ source: fragment({ bytes: gray }), inputs: { u_src: 0 }, uniforms: {} },
	];
	const size = [width, height];
	for (const divisor of [1, 2, 4, 8]) {
		passes.push({
			source: fragment({ bytes: angular }),
			inputs: { u_src: divisor === 1 ? 0 : passes.length },
			uniforms: {
				u_radian: ((Math.PI / 18) * blur) / divisor,
				u_center: [-0.2 * width, 0.5 * height],
				u_screen_size: size,
			},
		});
		passes.push({
			source: fragment({ bytes: radial }),
			inputs: { u_src: passes.length },
			uniforms: {
				u_step: (2 * blur) / divisor,
				u_center: [0, 0],
				u_screen_size: size,
			},
		});
	}
	const factor = intensity * 2;
	passes.push(
		{
			source: fragment({ bytes: mix, replace: { u_ratio: "qClock.x" } })
				.replace("void main", "uniform sampler2D past,older;\nvoid main")
				.replace(
					"texture2D(u_prev_output, v_uv)",
					"qClock.y == 3. ? texture(older,vUv):qClock.y==2.?texture(past,vUv):texture(u_prev_output,vUv)"
				),
			inputs: { u_curr_output: 9 },
			history: {
				u_prev_output: { cache: 0, age: 1 },
				past: { cache: 0, age: 2 },
				older: { cache: 0, age: 3 },
			},
			uniforms: {},
		},
		{
			source: fragment({ bytes: gradient }),
			inputs: { u_src0: 1, u_src1: 10, u_pattern: -1 },
			uniforms: { u_color: color, u_opacity: 1 },
		},
		{
			source: fragment({
				bytes: filter,
				replace: Number.isInteger(factor) ? { u_intensity: "0." } : undefined,
			}),
			inputs: {
				u_src: 11,
				u_lut0: -2 - Math.floor(factor),
				u_lut1: -2 - Math.ceil(factor),
			},
			uniforms: { u_intensity: factor % 1 },
		},
		{
			source: phantomFinish({ bytes: blend }),
			inputs: { u_src0: 12, u_base: 0, shutter: 9 },
			uniforms: { u_opacity: 1 },
		}
	);
	const stride = Math.floor(10 - 9 * (0.8 + 0.2 * rate));
	const step = historyStep({ frameRate });
	let frame = 0;
	const clock = (stamp: { seconds: number; duration: number }) => {
		const move = step(stamp);
		if (!move) frame = 0;
		if (move === 2) frame++;
		return [frame >= stride ? 0.9 : 0, stride + (frame % stride), 0, 0];
	};
	return {
		passes,
		clock,
		history: { frameRate, captures: [{ depth: 3, source: 10, stride: 1 }] },
	};
}
// A single low-bit displacement error changes the next sine hash and
// spreads through both history textures. Preserve multiply-add order in both passes.
function fuseFlow({ source, trail }: { source: string; trail: string }) {
	const phase =
		/\((\w+\+[\d.]+)\)\*([\d.]+)\+\((\w+\+[\d.]+)\)\*([\d.]+)\+fract\(iTime\)\*([\d.]+)/;
	const unpack = /(\w+)\.xy\+\1\.zw\/([\d.]+)/;
	const feedback =
		/(\w+)\s*=\s*([\d.]+)\*(\w+\([^;]+\));\s*(?:\/\/[^\n]*\n\s*)?\1\s*=\s*\(([\d.]+)\*(\w+)\s*\+\s*1\.\*\1\)\//;
	const tint = /(\w+)\*=([\d.]+);\s*\1\+=([\d.]+)\*(\w+);/;
	if (
		!tint.test(trail) ||
		!phase.test(source) ||
		!unpack.test(source) ||
		!feedback.test(source)
	)
		throw new Error("Missing light flow feedback operations.");
	return {
		update: source
			.replace(phase, "fma(fract(iTime),$5,fma(($1),$2,($3)*$4))")
			.replace(unpack, "fma($1.zw,vec2(1./$2),$1.xy)")
			.replace(feedback, "$1=fma(vec2($2),$3,$4*$5)/"),
		drift: trail.replace(tint, "$1=fma(vec4($3),$4,$2*$1);"),
	};
}

function flow({
	width,
	height,
	values,
	shaders: [filter, noise, copy, update, drift, save, blend],
	frameRate,
}: PulseSeekMaterial) {
	const [amount = 1, range = 0, intensity = 1, lut = 1] = values;
	const input = { inputWidth: 720, inputHeight: 1280 };
	const replace = { iTime: "qClock.x", flag: "qClock.y" };
	const fused = fuseFlow({
		source: fragment({ bytes: update, replace }),
		trail: fragment({ bytes: drift, replace }),
	});
	const prior = (cache: number) => ({ inputImageTexture: { cache, age: 1 } });
	const passes: Stage[] = [
		{
			source: fragment({ bytes: filter }),
			inputs: { inputTexture: 0, filterBgTexture: -1 },
			uniforms: { intensity: lut },
		},
		{
			source: fragment({ bytes: noise }),
			inputs: { inputImageTexture: 1 },
			uniforms: {
				lightNoise: 15,
				darkNoise: 35,
				invertLight: 0,
				u_alpha: amount,
				imageWidth: width,
				imageHeight: height,
			},
		},
		{
			source: fragment({ bytes: copy, replace }),
			inputs: { oriImageTexture: 2 },
			history: prior(0),
			uniforms: input,
		},
		{
			source: fused.update,
			inputs: { oriImageTexture: 2, inputImageTexture: 3 },
			uniforms: input,
		},
		{
			source: fused.drift,
			inputs: { uvImageTexture: 4, oriImageTexture: 2 },
			history: prior(1),
			uniforms: { ...input, mydis: range + 1 },
		},
		{
			source: fragment({ bytes: save, replace }),
			inputs: { inputImageTexture: 5 },
			uniforms: input,
		},
		{
			source: fragment({ bytes: blend }),
			inputs: { inputImageTexture: 6, oriImageTexture: 2 },
			uniforms: { ...input, alpha: intensity },
		},
		sourceOverStage({ layer: 7 }),
	];
	const step = historyStep({ frameRate });
	let first = true;
	const clock = (stamp: { seconds: number; duration: number }) => {
		const move = step(stamp);
		if (move !== 1) first = !move;
		return [Math.round(stamp.seconds * 1e6) / 1e6, Number(first), 0, 0];
	};
	return {
		passes,
		clock,
		history: {
			frameRate,
			captures: [
				{ source: 4, depth: 1, stride: 1 },
				{ source: 6, depth: 1, stride: 1 },
			],
		},
	};
}
export function pulseSeekGraph(material: PulseSeekMaterial) {
	if (material.kind === "analog-shutdown") return analogShutdown(material);
	if (material.kind === "cutaway-flash") return cutaway(material);
	if (material.kind === "spectrum-phantom") return phantom(material);
	if (material.kind !== "light-flow")
		throw new Error("Lens repeat needs a video session.");
	return flow(material);
}
export function openPulseSeek({
	kind,
	values,
	frameRate,
	...session
}: GraphSession & Settings) {
	if (kind === "lens-repeat")
		return openRepeat({ ...session, frameRate, values });
	const { width, height, data } = session;
	return openGraphSession({
		...session,
		...pulseSeekGraph({
			kind,
			values,
			frameRate,
			width,
			height,
			animation: data.animation,
			shaders: materialStages({ data }),
		}),
	});
}
