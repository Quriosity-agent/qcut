import { extractionClock } from "./extraction-clock.js";
import { layerAnimation } from "./layer-animation.js";
import {
	layerElapsed,
	layerSpeed,
	type LayerSession,
} from "./layer-session.js";
import { layerShader } from "./layer-composition.js";
import { compositionTime } from "./plate.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_STUTTER_PRESETS } from "./layer-stutter-presets.js";
export type StutterKind = (typeof LAYER_STUTTER_PRESETS)[number]["kind"];
export function isStutter(kind: string): kind is StutterKind {
	return LAYER_STUTTER_PRESETS.some((p) => p.kind === kind);
}

// In and out points are authored at 30fps, independently of the capture clock.
const bands = [
	[10, 20],
	[22, 32],
	[36, 46],
	[48, 58],
	[60, 68],
	[70, 78],
	[80, 88],
];
export function stutterTime({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	const elapsed = layerElapsed({ seconds, speed });
	return compositionTime({ elapsed, cycle: 3, loopStart: 32 / 31, speed });
}
const interpolationPeriod = 1000;

export function stutterNoiseSource({
	bytes,
	animatedBrightness = false,
}: {
	bytes: Buffer;
	animatedBrightness?: boolean;
}) {
	let source = fragment({
		bytes,
		replace: {
			u_evolution: "qClock.y",
			...(animatedBrightness ? { u_brightness: "qClock.x" } : {}),
		},
	});
	// Match Metal's operand order before the hash bias. A one-byte noise
	// difference can move the displacement across a hard edge.
	for (const [, yx, xy] of source.matchAll(
		/\bvec2\s+(_\d+)\s*=\s*(_\d+)\.yx\s*;/g
	)) {
		source = source.replaceAll(`(${xy} + ${yx})`, `(${yx} + ${xy})`);
	}
	// Scale the lattice before applying the octave position. In portrait
	// frames the other order rounds the fractional Y coordinate too early.
	return source.replaceAll(
		/\((_[a-z0-9]+) \* (_[a-z0-9]+)\) \/ vec2\(u_interpolationUVMap\)/g,
		`$1 * ($2 * ${1 / interpolationPeriod})`
	);
}

export function openStutter(session: LayerSession & { kind: StutterKind }) {
	const { width, height, values, data, frameRate } = session;
	const stages = materialStages(session);
	const [noise, upscale, flicker, mask, displacement, negative] = stages;
	const track = layerAnimation({ animation: data.animation });
	const evolution = track({
		name: "LumiTurbulentNoise_52-effect0#evolution#number",
	});
	const horizontal = track({
		name: "LumiDisplacementMap_54-effect0#horizontalIntensity#number",
	});
	const vertical = track({
		name: "LumiDisplacementMap_54-effect0#verticalIntensity#number",
	});
	const invert = track({
		name: "LumiNegative_54-effect1#negativeAlpha#number",
	});
	const screen = screenParams({ width, height });
	const small = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const speed = layerSpeed({ speed: values[0] });
	// A full-opacity adjustment clears hidden RGB at zero alpha before source-over.
	const invertHeld = fragment({
		bytes: negative,
		replace: { u_negativeAlpha: "qExtra.z" },
	}).replace("void main", "void invertHeld");
	const passes: Stage[] = [
		{
			...small,
			source: stutterNoiseSource({ bytes: noise }),
			inputs: {},
			uniforms: {
				u_cycle: 300,
				u_ScreenParams: screenParams(small),
				u_interpolationUVMap: interpolationPeriod,
				u_type: 0,
				u_offset: [0, 0],
				u_scale: [5.6, 0.21],
				u_rotate: 0,
				u_complexity: 7.86,
				u_subImpact: 0.7,
				u_subScale: 0.56,
				u_subRotate: 0,
				u_subOffset: [0, 0],
				u_brightness: -0.12,
				u_contrast: 0.52,
			},
		},
		{
			source: fragment({ bytes: upscale }),
			inputs: { inputImageTexture: 1 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: flicker, replace: { u_time: "qClock.x" } }),
			inputs: { u_inputTexture: 2 },
			uniforms: {
				u_frqW: 5,
				u_phaseR: 0,
				u_phaseG: 0,
				u_phaseB: 0,
				u_ampW: 0,
				u_frqR: 32.4,
				u_seed: 0.123,
				u_ampRL: 15,
				u_ampRC: 128,
				u_brightness: 1,
				u_ampR: 1,
				u_ampG: 1,
				u_ampB: 1,
				u_amp0: 0.2,
			},
		},
		{
			source: fragment({ bytes: mask, replace: { u_opacity: "qExtra.w" } }),
			inputs: { u_seqTexture: -1 },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_ScreenParams: screen,
				u_scale: [0.43, 0.43],
				u_rotation: 0,
				u_position: [0, 0],
				u_pivot: [0, 0],
				u_seqTexSize: [1080, 900],
				u_cropType: 1,
				u_edgeType: 3,
			},
		},
		{
			source: layerShader({
				body: `uniform sampler2D captured,field,pattern;
void main() {
  vec4 plate=texture(pattern,vUv);
  vec4 image=texture(captured,vUv);
  vec4 base=image+texture(field,vUv)*(1.-image.a);
  pixel=plate+roundEven(base*255.)/255.*(1.-plate.a);
}`,
			}),
			inputs: { pattern: 4, field: 3 },
			history: { captured: { cache: 0, age: 1 } },
			uniforms: {},
		},
		{
			source: fragment({
				bytes: displacement,
				replace: {
					u_horizontalIntensity: "qExtra.x",
					u_verticalIntensity: "qExtra.y",
				},
			}),
			inputs: { u_horizontalImage: 3, u_verticalImage: 3, u_InputTexture: 5 },
			uniforms: {
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalType: 1,
				u_verticalType: 0,
				u_edgeType: 0,
				u_ScreenParams: screen,
			},
		},
		{
			source:
				invertHeld +
				"\nvoid main(){invertHeld();if(pixel.a==0.)pixel=vec4(0.);}",
			inputs: { u_inputTex: 6 },
			uniforms: {},
		},
		sourceOverStage({ layer: 7 }),
	];
	return openGraphSession({
		...session,
		passes,
		premultiply: { name: "*", rounding: "byte" },
		extendedClock: true,
		history: {
			frameRate,
			capture: extractionClock({ fps: 3 }),
			captures: [{ source: 0, depth: 1, stride: 1, indexed: true }],
		},
		clock: ({ seconds, historyChange }) => {
			const time = stutterTime({ seconds, speed });
			const visible = bands.some(([a, b]) => time >= a / 30 && time < b / 30);
			return [
				Math.round(seconds * 1e6) / 1e6,
				Math.abs(evolution({ time })) / 90,
				historyChange === 0 ? 1 : 0,
				1,
				horizontal({ time }),
				vertical({ time }),
				invert({ time }),
				Number(visible),
			];
		},
	});
}
