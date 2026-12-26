import { layerGraph, type FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import { roundLattice } from "./seek-turbulence.js";
import {
	screenParams,
	portraitProgress,
	type PortraitPassOptions,
} from "./portrait-pass.js";

export function glowAnimation({ script }: { script: Buffer }) {
	const channel = layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
		subdivisions: 14,
	});
	const read = ({ name }: { name: string }) => [
		channel({ name }),
		channel({ name, axis: 1 }),
	];
	const [glowX, glowY] = read({ name: "ADBE_Position_0_0" });
	const [shadowX, shadowY] = read({ name: "ADBE_Position_2_2" });
	const opacity = channel({ name: "ADBE_Opacity_0_1" });
	return ({ seconds, duration }: FrameTime) => {
		const progress = portraitProgress({ seconds, duration });
		const time = { time: progress * 90 };
		return [
			progress,
			opacity(time) / 100,
			(glowX(time) - 503) / 570,
			(1080 - glowY(time)) / 150,
			(shadowX(time) - 503) / 570,
			(1080 - shadowY(time)) / 750,
			progress * 20,
		];
	};
}
export function glowDoubleGraph({
	width,
	height,
	script,
	values,
	shaders,
}: PortraitPassOptions & { script: Buffer }) {
	const graph = layerGraph({ width, height });
	const [
		color = 0.84,
		intensity = 0.8,
		distance = 0.35,
		size = 0.1022,
		distortion = 0.3,
	] = values;
	const clock = glowAnimation({ script });
	const matte = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_albedo: 0, u_matting: -1 },
		uniforms: {},
	});
	const half = {
		width: Math.max(1, width >> 1),
		height: Math.max(1, height >> 1),
	};
	const scale = {
		width: Math.max(1, Math.floor(width * 0.4)),
		height: Math.max(1, Math.floor(height * 0.4)),
	};
	function displace({ glow }: { glow: boolean }) {
		const source = roundLattice({
			source: fragment({
				bytes: shaders[6],
				replace: { u_Evolution: "qExtra.z" },
			}).replace("gl_FragColor = b;", "pixel = vec4(b.rgb*b.a,b.a);"),
		});
		return graph.stage({
			...half,
			source,
			inputs: { inputImageTexture: matte },
			uniforms: {
				u_Cycle: 0,
				u_ScreenParams: screenParams(half),
				u_Offset: [0, 0],
				u_Rotate: 0,
				u_Scale: [0.03, glow ? 0.01 + 0.69 * size : 0.05 + 0.45 * size],
				u_type: 0.28,
				u_Complexity: 2,
				u_SubImpact: 0.6,
				u_SubScale: 50,
				u_SubRotate: 0,
				u_SubOffset: [0, 0],
				u_Brightness: 0,
				u_Contrast: [
					0.01,
					glow ? 0.1 + 4.9 * distortion : 0.3 + 5.7 * distortion,
				],
				u_Range: 0.25,
			},
			clock,
		});
	}
	function copy({
		glow,
		input,
		base,
	}: {
		glow: boolean;
		input: number;
		base: number;
	}) {
		return graph.stage({
			...half,
			source: fragment({
				bytes: shaders[5],
				replace: {
					u_offset: glow ? "qClock.zw" : "qExtra.xy",
					u_progress: glow ? "qClock.x" : "0.",
				},
			}),
			inputs: { u_albedo: input, u_baseTex: base },
			uniforms: { u_distance: 2 * distance },
			clock,
		});
	}
	const soft = displace({ glow: false });
	const feather = graph.stage({
		...half,
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_albedo: soft },
		uniforms: {
			BlurSize: 18,
			u_BlurStep: 1,
			u_ScreenParams: screenParams(half),
		},
	});
	const shadow = copy({ glow: false, input: feather, base: feather });
	const border = displace({ glow: true });
	let light = border;
	const inputs: Record<string, number> = { u_InputTex: border, u_colorTex: -2 };
	for (let i = 0; i < 8; i++) {
		for (const angle of [0, 90]) {
			light = graph.stage({
				...scale,
				source: fragment({ bytes: shaders[0] }),
				inputs: { u_InputTex: light },
				uniforms: {
					u_DownSample: Math.max(1, 2 ** (i - 1)),
					GLOWSAMPLE: i === 0 ? 2 : 4,
					u_Angle: angle,
					u_ScreenParams: screenParams(scale),
				},
			});
		}
		inputs["u_GlowBlurTex" + (i + 1)] = light;
	}
	const sum = graph.stage({
		...scale,
		source: fragment({ bytes: shaders[4] }),
		inputs,
		uniforms: { u_colorValue: color, u_GlowIntensity: intensity },
	});
	const glow = copy({ glow: true, input: sum, base: inputs.u_GlowBlurTex1 });
	graph.stage({
		source: fragment({ bytes: shaders[2], replace: { u_layer0: "qClock.y" } }),
		inputs: { u_InputTex: 0, u_Matting: matte, u_Glow: glow, u_Blur: shadow },
		uniforms: {},
		clock,
	});
	return graph;
}
