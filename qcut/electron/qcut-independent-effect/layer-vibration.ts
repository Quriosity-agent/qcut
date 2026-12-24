import { pathShutter } from "./layer-vibration-shutter.js";
import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages, fragment } from "./seek-graph.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";
import { sourceOverStage } from "./source-composite.js";
import { vibrationClock } from "./layer-vibration-clock.js";
import { LAYER_VIBRATION_PRESETS } from "./layer-vibration-presets.js";

export type VibrationKind = (typeof LAYER_VIBRATION_PRESETS)[number]["kind"];
export function isVibration(kind: string): kind is VibrationKind {
	return LAYER_VIBRATION_PRESETS.some((p) => p.kind === kind);
}
export function vibrationGraph(
	session: Pick<LayerSession, "width" | "height" | "values"> & {
		animation?: Buffer | null;
		stages: readonly Buffer[];
	}
) {
	const {
		width,
		height,
		stages: [, field, fringe, ...stages],
	} = session;
	const graph = layerGraph(session),
		clock = vibrationClock(session);
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const blur = graph.stage(pathShutter({ clock, width, height }));
	const warped = graph.stage({
		source: roundLattice({
			source: fragment({ bytes: field, replace: { u_Contrast: "qClock.x" } }),
		}).replace(
			"void main() {",
			"void main() {if(qClock.x==0.){pixel=texture(inputImageTexture,vUv);return;}"
		),
		inputs: { inputImageTexture: blur },
		uniforms: {
			...turbulenceUniforms({ scale: 1.16, tile: 2 }),
			u_Cycle: 300,
			u_Evolution: 1.225,
			u_ScreenParams: screen,
		},
		clock: clock.warp,
	});
	const color = graph.stage({
		source: fragment({
			bytes: fringe,
			replace: { offset_x: "qClock.x", offset_y: "qClock.y" },
		}),
		inputs: { inputImageTexture: warped },
		uniforms: {},
		clock: clock.fringe,
	});
	const w = Math.min(width, 360),
		h = Math.max(1, Math.floor((w * height) / width));
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		materials: stages,
		layer: color,
		brightness: clock.brightness,
		size: { width: w, height: h },
		threshold: 0.2,
		spread: 0.1,
		channels: [0.25, 0.3, 0.35, 1],
		horizontalSpread: () => 2.64,
		combine: 0,
		mirror: true,
	});
	const lit = graph.stage({
		source: fragment({
			bytes: stages[6],
			replace: { u_Intensity: "qClock.x" },
		}),
		inputs: { u_InputTex: glow },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: clock.exposure,
	});
	const restored = graph.stage({
		source: fragment({ bytes: stages[7] }),
		inputs: { u_BaseTexure: glow, u_SourceTexture: lit },
		uniforms: {
			u_NeedBlend: 1,
			u_BlendMode: 0,
			u_UseSourceAlpha: 1,
			u_SourceOpacity: 1,
		},
	});
	graph.stage(sourceOverStage({ layer: restored }));
	return graph;
}
export function openVibration(session: LayerSession & { kind: VibrationKind }) {
	return openLayerSession({
		...session,
		graph: vibrationGraph({
			...session,
			animation: session.data.animation,
			stages: materialStages(session),
		}),
	});
}
