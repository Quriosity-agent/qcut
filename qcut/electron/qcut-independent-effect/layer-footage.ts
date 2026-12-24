import { shutter, meadow, pearl } from "./layer-footage-frames.js";
import { snow, rain, dream } from "./layer-footage-weather.js";
import { softGlow } from "./layer-soft-glow.js";
import { deepGlow } from "./layer-footage-glow.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { gaussianPass } from "./layer-blur.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_FOOTAGE_PRESETS } from "./layer-footage-presets.js";

export type FootageKind = (typeof LAYER_FOOTAGE_PRESETS)[number]["kind"];
export function isFootage(kind: string): kind is FootageKind {
	return LAYER_FOOTAGE_PRESETS.some((p) => p.kind === kind);
}

export interface FootagePlan {
	graph: LayerGraph;
	session: LayerSession;
	layout: ReturnType<typeof layerLayout>;
	stages: Buffer[];
}

function beams({ graph, session, layout, stages: [x, y, color] }: FootagePlan) {
	const {
		width,
		height,
		data,
		values: [speed, tint = 0.5, blur = 0.5, intensity = 0.5],
		profile: { clips = [] },
	} = session;
	const { name } = layout.placement({ id: 38 });
	const index = ["1_1", "16_9", "3_4", "4_3", "9_16"].indexOf(name);
	const clip = clips[index < 0 ? (width < height ? 4 : 1) : index];
	const light = layout.place({ id: 38, layer: -1, opacity: intensity * 2 });
	const strength = 40 * blur;
	const soft = gaussianPass({
		graph,
		layer: light,
		width,
		height,
		quality: 1,
		x,
		y,
		strength,
		maximum: strength,
	});
	const white = [1, 1, 1, 1];
	const foreground = graph.stage({
		source: fragment({ bytes: color }),
		inputs: { u_InputTexture: soft },
		uniforms: {
			u_shadowColor: white,
			u_middleColor: white,
			u_highlightColor: white,
			u_oriAlpha: tint,
		},
	});
	let background = graph.place({ layer: 0, pose: { scale: 1.02 } });
	const channel = layerAnimation(data);
	for (const id of [60, 59, 58, 57]) {
		const prefix = "LumiLayer_" + id + "-trs-blend#";
		const px = channel({ name: prefix + "position#vector" }),
			opacity = channel({ name: prefix + "opacity#number" });
		background = graph.place({
			layer: 0,
			pose: (f) => ({ x: px(f) / 1280, opacity: opacity(f) / 100 }),
			over: { background, mode: "add" },
		});
	}
	graph.blend({ foreground, background });
	return {
		timing: { speed, duration: 4 },
		clips: [{ ...clip, keyDuration: 4 }],
	};
}
function leaves({ graph, layout, session, stages }: FootagePlan) {
	const {
		width,
		height,
		values: [speed, luminance = 0.5],
	} = session;
	const background = graph.blend({
		background: 0,
		foreground: layout.place({ id: 45, layer: -2 }),
	});
	const foreground = deepGlow({
		graph,
		width,
		height,
		layer: layout.place({ id: 48, layer: -1 }),
		stages,
		exposure: 2.1 * luminance,
		quality: 0.60210526315789,
	});
	graph.blend({ background, foreground, mode: "screen" });
	return { timing: { speed, primeOnce: true } };
}

function fireflies({ graph, layout, session, stages }: FootagePlan) {
	const {
		width,
		height,
		values: [speed, intensity = 0.5],
	} = session;
	const exposure = -2 * intensity;
	const background = graph.stage({
		source: fragment({ bytes: stages[5] }),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_noUseLinearLight: 0,
			u_gamma: 2.2,
			u_redExposure: exposure,
			u_greenExposure: exposure,
			u_blueExposure: exposure,
			u_redOffset: 0,
			u_greenOffset: 0,
			u_blueOffset: 0,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
		},
	});
	const glow = deepGlow({
		graph,
		width,
		height,
		layer: layout.place({ id: 32, layer: -1 }),
		stages,
	});
	const foreground = graph.stage({
		source: fragment({ bytes: stages[6] }),
		inputs: { u_inputTexture: glow },
		uniforms: { u_intensity: 2 },
	});
	graph.blend({ background, foreground });
	return { timing: { speed } };
}

function interference({ graph, session, stages }: FootagePlan) {
	const {
		width,
		height,
		data,
		values: [
			speed,
			noise = 0.5,
			horizontal = 0.5,
			vertical = 0.5,
			opacity = 0.5,
		],
		profile: { clips = [] },
	} = session;
	const [chroma, grain] = stages.slice(5);
	// This material multiplies alpha after interpolation on the unsplit video.
	const crop = graph.stage({
		source: fragment({ bytes: stages[7] }),
		inputs: { u_seqTexture: -1 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_convertAlpha: 1,
			u_yFlip: 1,
			u_cropType: 1,
			u_scale: [1, 1],
			u_position: [0, 0],
			u_pivot: [0, 0],
			u_rotation: 0,
			u_edgeType: 0,
			u_opacity: 2 * opacity,
			u_seqTexSize: [510, 510],
		},
	});
	const split = graph.stage({
		source: fragment({ bytes: chroma }),
		inputs: { u_inputTexture: crop },
		uniforms: { u_offsetX: 0.1, u_offsetY: 0.1 },
	});
	const layer = graph.stage({
		source: fragment({ bytes: grain, replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: split },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			factor1: [1, 1, 1],
			u_scale: 0.2,
			u_scaleR: 1,
			u_scaleG: 1,
			u_scaleB: 1,
			u_monochrome: 0,
			u_Brightness: 0,
			u_Contrast: 1,
			u_combine: 4,
			u_Saturation: 0.5,
			u_onlyNoise: 0,
			u_intensity: noise * 0.2,
			u_intensityR: 1,
			u_intensityG: 1,
			u_intensityB: 1,
		},
		// Grain is seeded by the unscaled timestamp, including across composition loops.
		clock: (f) => [Math.round(f.seconds * 1e6) / 1e7],
	});
	const foreground = deepGlow({ graph, width, height, layer, stages });
	const mixed = graph.blend({ background: 0, foreground });
	const track = layerAnimation(data);
	const x = track({
			name: "LumiChromaticAberration_101-effect0#offsetX#number",
		}),
		y = track({ name: "LumiChromaticAberration_101-effect0#offsetY#number" });
	graph.stage({
		source: fragment({
			bytes: chroma,
			replace: { u_offsetX: "qClock.x", u_offsetY: "qClock.y" },
		}),
		inputs: { u_inputTexture: mixed },
		uniforms: {},
		clock: (f) => [x(f) * horizontal * 0.4, y(f) * vertical * 0.4],
	});
	return {
		timing: { speed },
		clips: clips.map((c) => ({ ...c, keyDuration: 74 / 24 })),
	};
}
function doorway({ graph, session, layout, stages }: FootagePlan) {
	const {
		width,
		height,
		data,
		profile: { clips = [] },
		values: [speed],
	} = session;
	const background = softGlow({
		graph,
		width,
		height,
		layer: 0,
		materials: stages,
		amount: 50,
		quality: 0.5,
		threshold: 0.5,
		exposure: 0.8,
	});
	const strength = layerAnimation(data)({
		name: "LumiGaussianBlur_25-effect1#blurIntensity#number",
	});
	const glow = gaussianPass({
		graph,
		width,
		height,
		layer: background,
		quality: 0.5,
		x: stages[4],
		y: stages[5],
		maximum: 20,
		strength,
	});
	// The native composition leaves the door layer transparent in these three layouts.
	const { name } = layout.placement({ id: 36 });
	if (["9_16", "5.8", "4_3"].includes(name))
		return { timing: { speed }, clips: [] };
	// The separate light plate is disconnected, including at both extremes of its intensity control.
	const door = layout.place({ id: 36, layer: -1 });
	graph.blend({ background: glow, foreground: door });
	const index = ["1_1", "16_9", "2.35_1", "3_4"].indexOf(name);
	return { timing: { speed }, clips: [clips[index]] };
}

type LayerOptions = Parameters<typeof openLayerSession>[0];
interface FootageSettings {
	timing: NonNullable<LayerOptions["timing"]>;
	clips?: LayerOptions["clips"];
	premultiply?: LayerOptions["premultiply"];
	profile?: LayerSession["profile"];
	data?: LayerSession["data"];
}
const builders = {
	"pearl-frame": pearl,
	"meadow-prelude": meadow,
	"chromatic-dream": dream,
	"sunlit-door": doorway,
	"glitch-static": interference,
	"melancholy-snow": snow,
	"banana-rain": rain,
	"forest-glow": leaves,
	"firefly-glow": fireflies,
	"stacked-shutter": shutter,
	"rising-beams": beams,
};
export function footageGraph({
	kind,
	session,
}: {
	session: LayerSession;
	kind: FootageKind;
}) {
	if (
		!Number.isSafeInteger(session.width) ||
		!Number.isSafeInteger(session.height) ||
		session.width < 1 ||
		session.height < 1 ||
		session.values.some(
			(value) => value !== undefined && !Number.isFinite(value)
		)
	)
		throw new RangeError("Invalid footage inputs.");

	const {
		width,
		height,
		data: { animation },
	} = session;
	const graph = layerGraph({ width, height });
	const layout = layerLayout({ width, height, animation, graph });
	if (
		kind !== session.profile.kind ||
		session.data.stages.length !== (session.profile.stages?.length ?? 0)
	)
		throw new Error("Invalid footage material.");
	const settings: FootageSettings = builders[kind]({
		graph,
		session,
		layout,
		stages: materialStages(session),
	});
	const profile = settings.profile ?? session.profile;
	const data = settings.data ?? session.data;
	const clips = settings.clips ?? profile.clips ?? [];
	const count =
		clips.length + profile.textures.length + (profile.streams?.length ?? 0);
	if (
		clips.some((c) => !c?.file) ||
		graph.passes.some((pass) =>
			Object.values(pass.inputs).some((slot) => slot < -count)
		)
	)
		throw new Error("Missing footage asset.");
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return { graph, ...settings, profile, data, clips };
}
export function openFootage({
	kind,
	...session
}: LayerSession & { kind: FootageKind }) {
	return openLayerSession({ ...session, ...footageGraph({ kind, session }) });
}
