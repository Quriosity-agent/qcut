import {
	barrelCoefficients,
	inverseLensCoefficients,
} from "./lens-polynomial.js";
import { kineticSmoothing } from "./layer-kinetic-track.js";
import { prismBounce } from "./layer-kinetic-bounce.js";
import { flarePulse } from "./layer-kinetic-pulse.js";
import { kineticSpin } from "./layer-kinetic-spin.js";
import { stripeFlash } from "./layer-kinetic-flash.js";
import { gaussianPass } from "./layer-blur.js";
import {
	layerShader,
	layerGraph,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import {
	openLayerSession,
	type LayerSession,
	layerSpeed,
} from "./layer-session.js";
import { materialStages, fragment } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { LAYER_KINETIC_PRESETS } from "./layer-kinetic-presets.js";
export type KineticKind = (typeof LAYER_KINETIC_PRESETS)[number]["kind"];
export function isKinetic(kind: string): kind is KineticKind {
	return LAYER_KINETIC_PRESETS.some((p) => p.kind === kind);
}
export interface KineticPlan {
	graph: LayerGraph;
	kind: KineticKind;
	width: number;
	height: number;
	frameRate?: number;
	values: LayerSession["values"];
	animation?: Buffer | null;
	stages: readonly Buffer[];
}
export function kineticGlow({
	whiteRamp = false,
	highlightScale,
	targetScale,
	sourceAlpha,
	quality,
	graph,
	width,
	height,
	stages: [highlight, x, y, blend],
	layer,
	threshold,
	radius,
	intensity,
}: Pick<KineticPlan, "graph" | "width" | "height" | "stages"> & {
	quality?: number;
	whiteRamp?: boolean;
	highlightScale?: number;
	targetScale?: number;
	sourceAlpha?: boolean;
	layer: number;
	threshold: (f: FrameTime) => number;
	radius: number;
	intensity: (f: FrameTime) => number;
}) {
	const scale =
		targetScale ??
		(quality === undefined ? 1 - radius / 200 : 0.075 + 0.225 * quality);
	const scaled = ({ factor }: { factor: number }) => ({
		width: Math.max(1, Math.floor(width * factor)),
		height: Math.max(1, Math.floor(height * factor)),
	});
	const reduced = scaled({ factor: scale });
	const screen = [
		reduced.width,
		reduced.height,
		1 + 1 / reduced.width,
		1 + 1 / reduced.height,
	];
	let blurred = graph.stage({
		...(highlightScale === undefined ? {} : scaled({ factor: highlightScale })),
		source: fragment({
			bytes: highlight,
			replace: { u_threshold: "qClock.x" },
		}),
		inputs: { u_inputTexture: layer },
		uniforms: { u_glowColors: Number(whiteRamp) },
		clock: (f) => [threshold(f)],
	});
	for (const [bytes, key] of [
		[x, "u_horzR"],
		[y, "u_vertR"],
	] as const) {
		blurred = graph.stage({
			...reduced,
			source: fragment({ bytes }),
			inputs: { u_inputTexture: blurred },
			uniforms: { u_sigma: 4, [key]: radius, u_ScreenParams: screen },
		});
	}
	return graph.stage({
		sourceAlpha,
		source: fragment({ bytes: blend, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_inputTexture: layer, u_blurTexture: blurred },
		uniforms: {
			u_glowColors: Number(whiteRamp),
			u_show: 0,
			u_blendMode: 0,
			...(whiteRamp
				? {
						u_midpoint: 0.5,
						u_colorLoops: 1,
						u_colorPhase: 0,
						u_colorA: [1, 1, 1],
						u_colorB: [0, 0, 0],
					}
				: {}),
		},
		clock: (f) => [intensity(f)],
	});
}
function punchZoom(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		animation,
		stages,
		values: [light, blur, speed, range = 0.3, size],
	} = plan;
	const track = layerAnimation({ animation });
	const x = track({ name: "AE_Transform_354-effect0#position_x#number" });
	const y = track({ name: "AE_Transform_354-effect0#position_y#number" });
	const z = track({ name: "AE_Transform_354-effect0#scale_x#number" });
	const zy = track({ name: "AE_Transform_354-effect0#scale_y#number" });
	const glow = track({ name: "AdjustGlow_356-effect0#glowIntensity#number" });
	const u = track({ name: "Radial_Blur_Root_356-effect1#Center_X#number" });
	const v = track({ name: "Radial_Blur_Root_356-effect1#Center_Y#number" });
	const amount = track({ name: "Radial_Blur_Root_356-effect1#Amount#number" });
	const fade = ({ duration, seconds }: FrameTime) =>
		Math.min(1, (Math.max(3, duration) - seconds) / 0.3);
	const layer = graph.place({
		layer: 0,
		edge: "mirror",
		pose: (f) => ({
			x: 0.5 + (((x(f) - 540) * range) / 0.3 / 1080) * fade(f),
			y: 0.5 - (((y(f) - 540) * range) / 0.3 / 1080) * fade(f),
			scaleY: 1 + (zy(f) / 100 - 1) * layerSpeed({ speed: size }) * fade(f),
			scaleX: 1 + (z(f) / 100 - 1) * layerSpeed({ speed: size }) * fade(f),
		}),
	});
	const lit = kineticGlow({
		...plan,
		layer,
		threshold: () => 0.2,
		radius: 100,
		intensity: (f) => glow(f) * (light === undefined ? 1 : light * 3) * fade(f),
	});
	const radial = graph.stage({
		sourceAlpha: true,
		source: fragment({
			bytes: stages[4],
			replace: { u_Amount: "qClock.x", u_Center: "qClock.yz" },
		}),
		inputs: { u_InputTex: lit },
		uniforms: {
			u_Quality: 64,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
		},
		clock: (f) => [amount(f) * (blur === undefined ? 1 : blur * 2), u(f), v(f)],
	});
	graph.blend({ foreground: radial, background: layer });
	return { speed, duration: 3.033333 };
}
const builders = {
	"prism-bounce": prismBounce,
	"flare-pulse": flarePulse,
	"kinetic-spin": kineticSpin,
	"stripe-flash": stripeFlash,
	"punch-pull": punchPull,
	"twist-zoom": twistZoom,
	"punch-zoom": punchZoom,
};
export function kineticGraph({ kind, ...plan }: Omit<KineticPlan, "graph">) {
	const graph = layerGraph(plan);
	const timing = builders[kind]({ ...plan, kind, graph });
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return { graph, timing };
}
export async function openKinetic({
	kind,
	...session
}: LayerSession & { kind: KineticKind }) {
	const { width, height, values, data } = session;
	return openLayerSession({
		...session,
		...kineticGraph({
			kind,
			width,
			height,
			frameRate: session.frameRate,
			values,
			animation: data.animation,
			stages: materialStages(session),
		}),
	});
}
function twistZoom(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		animation,
		stages,
		values: [quantity, distortion, speed, blur = 1, light = 1],
	} = plan;
	const track = layerAnimation({ animation });
	const samples = track({
		name: "LumiDirectionBlur_45-effect0#intensity#number",
	});
	const turbulence = "TurbulenceDisplacement_45-effect1#";
	const size = track({ name: turbulence + "size#number" });
	const frequency = track({ name: turbulence + "quantity#number" });
	const complexity = track({ name: turbulence + "complexity#number" });
	const scaleX = track({ name: "AE_Transform_45-trs#scale#vector" });
	const scaleY = track({ name: "AE_Transform_45-trs#scale#vector", axis: 1 });
	const step = ({ time }: FrameTime) =>
		frequency({ time }) * (quantity === undefined ? 1 : quantity * 2);
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const streak = graph.stage({
		source: fragment({ bytes: stages[4], replace: { u_Sample: "qClock.x" } }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			u_Angle: 90,
			u_Steps: 2,
			u_ExpandFlag: 0,
			u_mirrorEdge: 1,
			u_ScreenParams: screen,
		},
		clock: (f) => [Math.floor(samples(f) * blur)],
	});
	const noiseW = Math.max(1, Math.floor(width / 4)),
		noiseH = Math.max(1, Math.floor(height / 4));
	const noise = graph.stage({
		width: noiseW,
		height: noiseH,
		source: fragment({
			bytes: stages[5],
			replace: { u_Scale: "qClock.xx", u_Complexity: "qClock.y" },
		}).replaceAll(/34\.532\+(evol\d)\*n2/g, "fma($1,n2,34.532)"),
		inputs: {},
		uniforms: {
			u_ScreenParams: [noiseW, noiseH, 1 + 1 / noiseW, 1 + 1 / noiseH],
			u_Offset: [0.5, 0],
			u_Evolution: 342 / 120,
			u_SubOffset: [0, 0],
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_Rotate: 0,
			u_Cycle: 300,
			u_type: 0,
		},
		clock: (f) => [step(f), complexity(f)],
	});
	const warped = graph.stage({
		source: fragment({
			bytes: stages[6],
			replace: { u_Scale: "qClock.xx", u_Contrast: "qClock.y" },
		}),
		inputs: { inputImageTexture: streak, noiseTexture: noise },
		uniforms: {
			u_ScreenParams: screen,
			u_type: 0,
			u_fix_type: 0,
			motion_tile_type: 2,
			u_Range: 0.3,
			u_Brightness: 0,
		},
		clock: (f) => [step(f), size(f) * (distortion ?? 1)],
	});
	const layer = kineticGlow({
		...plan,
		layer: warped,
		threshold: () => 0.4,
		radius: 20,
		intensity: () => light * 0.3,
	});
	graph.stage({
		sourceAlpha: true,
		source: layerShader({
			body: `
 uniform sampler2D current,original;
 void main(){
  vec2 p=(vUv-vec2(695./1394.,1.-2348.73/2356.))/qClock.xy+vec2(.5,1.-2347./2356.);
  vec4 color=texture(current,p);
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))color=vec4(0.);
  pixel=mix(texture(original,p),color,qClock.z);
 }`,
		}),
		inputs: { current: layer, original: 0 },
		uniforms: {},
		clock: (f) => [
			scaleX(f) / 100,
			scaleY(f) / 100,
			Math.min(1, (Math.max(3, f.duration) - f.seconds) / 0.3),
		],
	});
	return {
		initialSpeed: speed === undefined ? 1 : speed * 3.5 + 0.5,
		duration: Number.MAX_SAFE_INTEGER,
	};
}
function punchPull(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		animation,
		stages,
		values: [speed, intensity = 1, light, distortion = 1, blur = 1],
	} = plan;
	const track = layerAnimation({ animation });
	const duration = 3 - 0.00001;
	const initialSpeed =
		speed === undefined ? 1 : speed * speed + 0.5 * speed + 0.5;
	const smooth = kineticSmoothing({
		intensity,
		frameRate: plan.frameRate,
		cycle: duration,
		speed: initialSpeed,
	});
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	function frameCamera({ id, origin }: { id: string; origin: number[] }) {
		const x = track({ name: id + "#position#vector" }),
			y = track({ name: id + "#position#vector", axis: 1 }),
			scale = track({ name: id + "#scale#vector" });
		const dx = smooth({ initial: origin[0], value: x }),
			dy = smooth({ initial: origin[1], value: y }),
			gain = smooth({ initial: origin[2], value: scale });
		return (f: FrameTime) => ({
			x: dx(f) / 720,
			y: 1 - dy(f) / 1280,
			scale: gain(f) * 0.015,
		});
	}
	const background = graph.place({
		layer: 0,
		edge: "mirror",
		pose: frameCamera({
			id: "LumiLayer_16-trs",
			origin: [346.585, 613.892, 70.384],
		}),
	});
	const amount = track({ name: "LumiRadialBlur_41-effect1#amount#number" });
	let lens = graph.stage({
		source: fragment({
			bytes: stages[4],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_inverseGammaCorrection: 1,
			u_gamma: 2.2,
			u_center: [0.5, 0.5],
			u_quality: 11.1571,
			u_blurType: 1,
			u_normalizationSample: 50,
			u_sampleScale: 8,
			u_sampleBias: 5,
			u_dither: 0.5,
			u_weightDecay: 0.965,
			u_borderType: 1,
			u_blurAlpha: 1,
		},
		clock: (f) => [(amount(f) * blur) / 200],
	});
	for (const inverse of [true, false]) {
		const angle = track({
			name:
				"LumiOpticsCompensation_41-effect" + (inverse ? 2 : 3) + "#fov#number",
		});
		lens = graph.stage({
			source: fragment({
				bytes: stages[5],
				replace: { u_distortParam1: "qClock.x", u_distortParam2: "qClock.y" },
			}),
			inputs: { u_inputTexture: lens },
			uniforms: {
				u_center: [0.490292, 0.494149],
				u_fovXScale: 1,
				u_fovYScale: height / width,
				u_inverseLensDistortion: Number(inverse),
				u_fillBorders: 1,
			},
			clock: (f) => {
				// These tracks reach 130° (pincushion) and 20° (barrel), below the next polynomial segment.
				const t = (angle(f) * distortion) / 180;
				return inverse
					? inverseLensCoefficients({ turn: t })
					: barrelCoefficients({ turn: t });
			},
		});
		lens = graph.stage({
			source: fragment({ bytes: stages[6] }),
			inputs: { u_inputTexture: lens },
			uniforms: { u_ScreenParams: screen },
		});
	}
	const opacity = track({ name: "LumiLayer_41-trs-blend#opacity#number" });
	const camera = frameCamera({
		id: "LumiLayer_41-trs-blend",
		origin: [409.921, 558.088, 85.0547],
	});
	const cover = smooth({ initial: 100, value: opacity });
	// The opacity ramp is quantized to RGBA8 before blending over the second camera.
	const top = graph.place({
		layer: lens,
		edge: "mirror",
		pose: (f) => ({ ...camera(f), opacity: cover(f) / 100 }),
	});
	const mix = graph.blend({ foreground: top, background });

	const threshold = track({ name: "LumiGlow_20-effect0#threshold#number" });
	const lit = kineticGlow({
		...plan,
		layer: mix,
		quality: 0.111571,
		threshold: smooth({ initial: 1, value: threshold }),
		radius: 100,
		intensity: () => 0.71 * (light === undefined ? 1 : light * 1.25),
	});
	const strength = track({
		name: "LumiGaussianBlur_20-effect1#intensity#number",
	});
	gaussianPass({
		graph,
		width,
		height,
		layer: lit,
		maximum: 90,
		x: stages[8],
		y: stages[7],
		quality: 0.278928,
		strength: (f) => strength(f) * blur,
	});
	graph.passes[graph.passes.length - 1].sourceAlpha = true;
	return { duration, initialSpeed };
}
