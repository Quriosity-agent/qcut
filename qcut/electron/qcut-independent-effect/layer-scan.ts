import { topDownSampler } from "./layer-sampling.js";
import { layerAnimation } from "./layer-animation.js";
import { LAYER_SCAN_PRESETS } from "./layer-scan-presets.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { sourceOverStage } from "./source-composite.js";
import { glowBlur } from "./layer-bloom.js";
import { fragment, materialStages } from "./seek-graph.js";
import { orbitTransform, orbitLens } from "./layer-orbit.js";

export type ScanKind = (typeof LAYER_SCAN_PRESETS)[number]["kind"];
export function isScan(kind: string): kind is ScanKind {
	return LAYER_SCAN_PRESETS.some((p) => p.kind === kind);
}
const progress = { progress: "qClock.x" };
const clock = ({ time }: FrameTime) => [time / 3];
export function scanGraph({
	width,
	height,
	animation,
	stages: [track, turn, dispersion, mask, x, y, finish],
	values: [, light, warp],
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	stages: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	const trackAt = layerAnimation({ animation });
	const fallOff = trackAt({ name: "LumiBlit_96-effect0#Falloff#number" });
	const graph = layerGraph({ width, height });
	const u_ScreenParams = [width, height, 1 + 1 / width, 1 + 1 / height];
	const intensity = light === undefined ? 1 : light * 2;
	const distortion = warp === undefined ? 1 : warp * 1.5;
	const projected = graph.stage({
		source: fragment({ bytes: track, replace: progress }),
		inputs: {
			inputImageTexture0: 0,
			inputImageTexture2: -3,
			angleTex0: -1,
			posTex: -2,
		},
		uniforms: { u_ScreenParams },
		clock,
	});
	const { aspect, depth } = orbitLens({ width, height });
	const [, , c, s] = orbitTransform({ scale: 100, angle: -359.881 });
	// The mirrored plane extends a full tile beyond each side of the visible card.
	const layer = graph.stage({
		vertex: `#version 410 core
out vec2 vUv;
uniform vec4 rotation;
uniform float depth;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 vec2 a=6.*vUv-3.;vUv=a*.5+.5;
 gl_Position=vec4(mat2(rotation.xy,rotation.zw)*a,0.,depth);
}`,
		source: fragment({ bytes: turn }),
		inputs: { inputTex: projected },
		uniforms: {
			u_mirrorEdge: 1,
			u_alpha: 1,
			rotation: [
				depth * c,
				depth * s * aspect,
				(-depth * s) / aspect,
				depth * c,
			],
			depth,
		},
	});
	const lightLayer = graph.stage({
		source: topDownSampler({
			source: fragment({
				bytes: dispersion,
				replace: { ...progress, u_fallOff: "qClock.y" },
			}),
			sampler: "u_mask_wb",
		}),
		inputs: {
			u_inputTexture: layer,
			u_AngleEndTexture: -4,
			u_ScaleTexture: -5,
			u_mask_wb: -3,
		},
		uniforms: {
			u_ScreenParams,
			u_scaleStart: 1,
			u_angleStart: 0,
			u_scaleEnd: distortion,
			u_angleEnd: distortion,
			u_centerX: 0.5,
			u_centerY: 0.5,
			u_colorEnd: [1, 0, 0, 0],
			u_colorMid: [0, 1, 0, 0],
			u_colorStart: [0, 0, 1, 0],
			u_luminance: intensity,
		},
		clock: (frame: FrameTime) => [frame.time / 3, fallOff(frame) / 100],
	});
	// The adjustment is composited over its own result before the glow mask samples it.
	const input = graph.blend({ background: lightLayer, foreground: lightLayer });
	const blur = glowBlur({
		graph,
		session: { width, height },
		mask,
		x,
		y,
		input,
		radius: 18.5,
		threshold: trackAt({
			name: "LumiBCCGlowOBS_137-effect0#glowThreshold#number",
		}),
	});
	const glow = graph.stage({
		source: fragment({ bytes: finish, replace: progress }),
		inputs: {
			u_InputTexture: input,
			u_BlurTexture: blur,
			u_GlowInTexture: -6,
			u_GlowTTexture: -7,
		},
		uniforms: {
			u_Intensity: intensity,
			u_ShowMode: 2,
			u_Combine: 1,
			u_GlowChannels: 0,
			u_ColorB: [1, 1, 1],
			u_ColorA: [0, 0, 0],
			u_Threshold: 0,
		},
		clock,
	});
	graph.stage(sourceOverStage({ layer: glow }));
	return graph;
}
export function openScan(session: LayerSession & { kind: ScanKind }) {
	const graph = scanGraph({
		...session,
		stages: materialStages(session),
		animation: session.data.animation,
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0] },
	});
}
