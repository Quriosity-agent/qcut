import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { eraserResolution } from "./portrait-eraser.js";

interface GlassOptics {
	coverage: () => number;
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: readonly Buffer[];
}
export function glassMaskRadius({
	width,
	height,
}: Pick<GlassOptics, "width" | "height">) {
	const span = Math.max(Math.min(width, height), Math.max(width, height) / 2);
	const samples = 29.7;
	const radius = span * 0.07;
	return {
		samples,
		sigmaX: radius / (2.5 * width),
		sigmaY: radius / (2.5 * height),
		u_stepX: radius / (samples * width),
		u_stepY: radius / (samples * height),
	};
}
function fieldMask({ graph, width, height, shaders, coverage }: GlassOptics) {
	const { samples, sigmaX, sigmaY, u_stepX, u_stepY } = glassMaskRadius({
		width,
		height,
	});
	const small = eraserResolution({ width, height, ratio: 0.15 });
	const large = eraserResolution({ width, height, ratio: 0.3 });
	const scene = coverage();
	const copy = fragment({ bytes: shaders[21] });
	const blit = ({ layer, size }: { layer: number; size: typeof small }) =>
		graph.stage({
			...size,
			source: copy,
			inputs: { sucaiImageTexture: layer },
			uniforms: {},
		});
	const base = blit({ layer: scene, size: small });
	const uniforms = {
		u_ScreenParams: screenParams(small),
		u_inverseGammaCorrection: 1,
		u_gamma: 2.2,
		u_spaceDither: 0,
		u_stepX,
		u_stepY,
		u_borderType: 0,
		u_blurAlpha: 1,
	};
	const horizontal = graph.stage({
		...small,
		source: fragment({ bytes: shaders[22] }),
		inputs: { u_inputTexture: base },
		uniforms: { ...uniforms, u_sampleX: samples, u_sigmaX: sigmaX },
	});
	const vertical = graph.stage({
		...small,
		source: fragment({ bytes: shaders[23] }),
		inputs: { u_inputTexture: horizontal },
		uniforms: { ...uniforms, u_sampleY: samples, u_sigmaY: sigmaY },
	});
	return blit({ layer: vertical, size: large });
}
export function glassRefraction({
	graph,
	width,
	height,
	shaders,
	coverage,
	values,
	steps,
	light,
}: GlassOptics & {
	values: readonly (number | undefined)[];
	steps: (frame: FrameTime) => number;
	light: (frame: FrameTime) => number;
}) {
	const [intensity = 0.5, , vertical = 0.5, horizontal = 0.5] = values;
	const u_ScreenParams = screenParams({ width, height });
	const mask = fieldMask({ graph, width, height, shaders, coverage });
	let field = graph.stage({
		source: fragment({ bytes: shaders[14] }),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_property: 0,
			u_edgeMode: 2,
			u_maskCenter: [79 / 180 + horizontal - 0.5, vertical - 0.1],
			u_maskSize: [83 / 45, 173 / 256],
		},
	});
	const source = fragment({ bytes: shaders[15] }).replace(
		/uniform\s+int\s+u_steps\s*;/,
		"\n#define u_steps int(qClock.x)\n"
	);
	for (const angle of [0, Math.PI / 2, 0, Math.PI / 2]) {
		field = graph.stage({
			source,
			inputs: { u_inputTexture: field },
			uniforms: { u_ScreenParams, u_stride: 0.17, u_angle: angle },
			clock: (f) => [Math.max(1, Math.floor(steps(f) * 3))],
		});
	}
	return graph.stage({
		source: fragment({
			bytes: shaders[16],
			replace: { u_lightIntensity: "qClock.x" },
		}).replace("#define v_xy vUv", "#define v_xy ((vUv-.5)*u_ScreenParams.xy)"),
		inputs: {
			u_inputTexture: 0,
			u_heightTexture: field,
			maskImageTexture: mask,
		},
		uniforms: {
			u_ScreenParams,
			u_lightMode: 0,
			u_lightDirOrPos: [-0.414866596, 0.095779501, 0.904827058],
			u_lightColor: [1, 1, 1],
			u_ambient: 0.5,
			u_diffuse: 0.5,
			u_metallic: 1,
			u_specular: 0.5,
			u_roughness: 40,
			u_height: (Math.max(width, height) * 29 * intensity) / 1000,
			u_displacement: 28,
			u_wrapMode: 1,
		},
		clock: (f) => [light(f)],
	});
}
