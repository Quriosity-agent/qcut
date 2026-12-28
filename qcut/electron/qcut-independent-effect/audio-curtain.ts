import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { curtainMotion } from "./audio-curtain-motion.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Options {
	width: number;
	height: number;
	file: string;
	signal: AbortSignal;
	readMask: () => SkinMaskFrame;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

function curtainSource({ bytes }: { bytes: Buffer }) {
	const fields = {
		u_rotate: "poses.x",
		u_posx: "poses.y",
		u_posy: "poses.z",
		u_size: "poses.w",
		u_type: "styles.x",
		u_time: "styles.y",
		u_sizeTrigger3: "styles.z",
	};
	let text = fragment({ bytes, replace: { u_sample: "qClock.x" } }).replace(
		"void main()",
		"uniform vec4 poses[5],styles[5];\nvoid main()"
	);
	for (const [key, field] of Object.entries(fields)) {
		const [array, axis] = field.split(".");
		const declaration = "uniform float " + key + "[5];";
		if (text.includes(declaration))
			text = text
				.replace(declaration, "")
				.replace(new RegExp(key + "\\[(\\w+)\\]", "g"), array + "[$1]." + axis);
	}
	return text;
}
export function openCurtain({
	width,
	height,
	values,
	file,
	signal,
	readMask,
	shaders,
}: Options) {
	const motion = curtainMotion({ width, height, values });
	let beams: ReturnType<typeof motion>;
	const [shape, x, y, paint, exposure, compose] = shaders;
	const graph = layerGraph({ width, height });
	const screen = { u_ScreenParams: screenParams({ width, height }) };
	const matte = graph.stage({
		source: fragment({ bytes: shape }),
		inputs: {},
		uniforms: screen,
	});
	const half = {
		width: Math.max(1, width >> 1),
		height: Math.max(1, height >> 1),
	};
	const copy = layerShader({
		body: "uniform sampler2D imageA;void main(){pixel=texture(imageA,vUv);}",
	});
	const small = graph.stage({
		source: copy,
		inputs: { imageA: matte },
		uniforms: {},
		...half,
	});
	const blur = ({ stretch }: { stretch: number }) => {
		const unit = Math.min(half.width, half.height);
		let current = small;
		for (const axis of ["X", "Y"]) {
			const horizontal = axis === "X";
			current = graph.stage({
				source: fragment({ bytes: horizontal ? x : y }),
				inputs: { u_inputTexture: current },
				...half,
				uniforms: {
					u_ScreenParams: screenParams(half),
					u_inverseGammaCorrection: 1,
					u_gamma: 2.2,
					u_scalex: stretch,
					["u_sample" + axis]: 23.1,
					["u_sigma" + axis]:
						(0.02 * unit) / (horizontal ? half.width : half.height),
					u_spaceDither: 0,
					u_stepX: (0.1 * unit) / (23.1 * half.width),
					u_stepY: (0.1 * unit) / (23.1 * half.height),
					u_borderType: 3,
					u_blurAlpha: 1,
				},
			});
		}
		return graph.stage({
			source: copy,
			inputs: { imageA: current },
			uniforms: {},
		});
	};
	const soft = blur({ stretch: 1 });
	const inner = blur({ stretch: 0.936 });
	const pulse = {
		samples: [
			{ name: "poses", width: 4 as const, count: 5, sample: () => beams.main },
			{
				name: "styles",
				width: 4 as const,
				count: 5,
				sample: () => beams.extra,
			},
		],
		clock: () => [beams.count],
	};
	const layer = graph.stage({
		source: curtainSource({ bytes: paint }),
		inputs: { u_inputTex: 0, u_spectrumTex: matte, u_spectrumTex2: inner },
		uniforms: screen,
		...pulse,
	});
	const boosted = graph.stage({
		source: fragment({ bytes: exposure }),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_noUseLinearLight: 0,
			u_gamma: 2.2,
			u_redExposure: 1.3,
			u_greenExposure: 1.3,
			u_blueExposure: 1.3,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
		},
	});
	graph.stage({
		source: curtainSource({ bytes: compose }),
		inputs: {
			u_inputTex: 0,
			u_spectrumTex: matte,
			u_spectrumTex2: soft,
			u_spectrumTex3: boosted,
		},
		uniforms: {
			...screen,
			u_rotate2: (values[3] ?? 0.5) * 2,
			u_sizeTrigger3: values[4] ?? 0.6,
		},
		...pulse,
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [],
		},
		prepare: ({ seconds, duration, spectrum }) => {
			const bounds = spectrum ? silhouetteBounds(readMask()) : null;
			beams = motion({
				seconds,
				spectrum,
				center: bounds ? bounds.x + bounds.width / 2 : undefined,
			});
			return graph.timing({ time: seconds, seconds, duration });
		},
	});
}
