import { attributeChannels, attributePlayback } from "./ae-attributes.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Parameters {
	script: Buffer;
	values: readonly (number | undefined)[];
}

export function teleportMotion({ script, values }: Parameters) {
	const [speed = 0.33, luminance = 0.5, shift = 0.5, intensity = 0.8] = values;
	const playback = attributePlayback({ duration: 68 / 30, speed });
	const { channel, at } = attributeChannels({ animation: script });
	const x = channel({ name: "ADBE_Position_0_3" });
	const y = channel({ name: "ADBE_Position_0_3", axis: 1 });
	const bx = channel({ name: "ADBE_Position_4_11" });
	const by = channel({ name: "ADBE_Position_4_11", axis: 1 });
	const heading = channel({ name: "ADBE_Motion_Blur_0001_0_0" });
	const amount = channel({ name: "ADBE_Motion_Blur_0002_0_1" });
	const center = channel({ name: "PEDG_0002_0_2" });
	const left = channel({ name: "PEDG_0002_1_4" });
	const right = channel({ name: "PEDG_0002_2_7" });
	const leftFill = channel({ name: "PEDG_0024_1_5" });
	const rightFill = channel({ name: "PEDG_0024_2_8" });
	const leftAlpha = channel({ name: "ADBE_Opacity_1_6" });
	const rightAlpha = channel({ name: "ADBE_Opacity_2_9" });
	const gain = Math.fround(intensity);
	const distance = gain * 1.5;
	const light = 0.3 * Math.fround(luminance);
	const offset = (800 * Math.fround(shift)) / 1080;
	return ({ seconds }: { seconds: number }) => {
		const { progress } = playback({ seconds });
		const frame = progress * 68 + 8;
		const f = at({ progress }),
			hard = at({ progress: Math.floor(progress * 68) / 68 });
		const angle = heading(hard);
		const amountPx = amount(f) * gain;
		const tx = (x(f) / 1080 - 0.5) * distance,
			ty = (y(f) / 1920 - 0.5) * distance;
		return {
			bg: [
				((bx(f) / 1080) * distance) / 3,
				((by(f) / 1920) * distance) / 3,
				angle,
				Math.floor(amountPx * 0.5),
			],
			blur: [angle, Math.floor(amountPx)],
			glow: [
				tx,
				ty,
				center(f) * light,
				1,
				tx - offset,
				left(f) * light,
				leftFill(f) * 0.01,
				frame >= 19 && frame <= 38 ? leftAlpha(hard) * 0.01 : 0,
				tx + offset,
				right(f) * light,
				rightFill(f) * 0.01,
				frame >= 23 && frame <= 41 ? rightAlpha(hard) * 0.01 : 0,
			],
		};
	};
}

import { screenParams } from "./seek-edge-pass.js";
import { directionalSamples } from "./directional-samples.js";
export function teleportGraph({
	width,
	height,
	script,
	values,
	shaders,
}: Parameters & { width: number; height: number; shaders: readonly Buffer[] }) {
	const graph = layerGraph({ width, height });
	const motion = teleportMotion({ script, values });
	const screenSize = screenParams({ width, height });
	let current: ReturnType<typeof motion>;
	let first = true;
	let initial = true;
	const cut = graph.stage({
		source: fragment({ bytes: shaders[0] }).replace(
			"#define uv0 vUv",
			"#define uv0 vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { matTex: -1, inputTex: 0 },
		uniforms: {},
	});
	const bg = graph.stage({
		source: directionalSamples({
			bytes: shaders[1],
			count: "qClock.w",
			replace: { pos: "qClock.xy", u_Angle: "qClock.z" },
		}),
		inputs: { inputTex: 0 },
		uniforms: { u_Steps: 1, u_ScreenParams: screenSize },
		clock: (f) => {
			current = motion(f);
			initial = first;
			first = false;
			return current.bg;
		},
	});
	const inputs: Record<string, number> = { u_InputTex: cut };
	let last = cut;
	for (let i = 0; i < 8; i++) {
		const clock = () =>
			initial
				? [Math.max(1, 2 ** (i - 1)), i === 0 ? 2 : 4]
				: [[1, 1, 2, 4, 12.5, 25, 50, 100][i], [3, 6, 6, 6, 4, 4, 4, 4][i]];
		for (const j of [0, 1]) {
			const scale = j === 0 ? 0.5 : 0.3;
			const size = {
				width: Math.max(1, Math.floor(width * scale)),
				height: Math.max(1, Math.floor(height * scale)),
			};
			last = graph.stage({
				...size,
				source: directionalSamples({
					bytes: shaders[2],
					count: "qClock.y",
					replace: { u_DownSample: "qClock.x" },
				}),
				inputs: { u_InputTex: last },
				uniforms: { u_Angle: j * 90, u_ScreenParams: screenParams(size) },
				clock,
			});
		}
		inputs["u_GlowBlurTex" + (i + 1)] = last;
	}
	const light = graph.stage({
		source: fragment({
			bytes: shaders[3],
			replace: {
				pos: "qLayers[0].xy",
				u_GlowIntensity: "qLayers[0].z",
				src_alpha: "qLayers[0].w",
				pos_l: "vec2(qLayers[1].x,qLayers[0].y)",
				pos_r: "vec2(qLayers[2].x,qLayers[0].y)",
				u_GlowIntensity_l: "qLayers[1].y",
				src_alpha_l: "qLayers[1].z",
				alpha_l: "qLayers[1].w",
				u_GlowIntensity_r: "qLayers[2].y",
				src_alpha_r: "qLayers[2].z",
				alpha_r: "qLayers[2].w",
			},
		}).replace("out vec4 pixel;", "out vec4 pixel;\nuniform vec4 qLayers[3];"),
		inputs,
		uniforms: { u_ScreenParams: screenSize, alpha: 1 },
		samples: [
			{ name: "qLayers", width: 4, count: 3, sample: () => current.glow },
		],
	});
	const streak = graph.stage({
		source: directionalSamples({
			bytes: shaders[4],
			count: "qClock.y",
			replace: { u_Angle: "qClock.x" },
		}),
		inputs: { inputTex: light },
		uniforms: { u_Steps: 1, u_ScreenParams: screenSize },
		clock: () => current.blur,
	});
	graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: { bgTex: bg, matMidTex: streak },
		uniforms: {},
	});
	return { ...graph, indices: () => ({ streams: [], clips: [] }) };
}
