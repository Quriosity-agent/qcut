import { layerGraph } from "./layer-composition.js";
import type { PORTRAIT_LAYERS } from "./portrait-layer-presets.js";
import { fragment } from "./seek-graph.js";
import { streamIndex } from "./seek-stream.js";

type Profile = (typeof PORTRAIT_LAYERS)[number];
interface Options {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	profile: Profile;
}

function flashSource({
	bytes,
	width,
	height,
	blend = 0,
	filter = 0,
}: {
	bytes: Buffer;
	width: number;
	height: number;
	blend?: number;
	filter?: number;
}) {
	const size = Math.max(width, height);
	const uv = `((vUv-.5)*vec2(${width / size},${-height / size})+.5)`;
	return fragment({ bytes })
		.replace(/#define sucaiUV vUv/g, `#define qFlashTex ${uv}`)
		.replace(
			/vec2 sucaiUV\s*=\s*vec2\s*\(sucaiUV/g,
			"vec2 sucaiUV =vec2 (qFlashTex"
		)
		.replace(
			/texture2D\(_MainTex,\s*sucaiUV\)\*op/g,
			"texture2D(_MainTex,qFlashTex)*op"
		)
		.replace(
			/uniform int blendMode2?;/g,
			(match) =>
				`\n#define ${match.includes("2") ? "blendMode2" : "blendMode"} ${blend}\n`
		)
		.replace(/uniform int usefilter;/g, `\n#define usefilter ${filter}\n`);
}
export function portraitLayerGraph({
	width,
	height,
	values,
	shaders,
	profile,
}: Options) {
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length ||
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid portrait layer inputs.");
	const graph = layerGraph({ width, height });
	const defaults = [
		profile.defaultValue,
		profile.secondaryDefault,
		...profile.extraControls.map((c) => c.defaultValue),
	];
	const controls = defaults.map((v, i) => Math.fround(values[i] ?? v));
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	let speed = 1;
	switch (profile.layout) {
		case "flash":
		case "gold": {
			const gold = profile.layout === "gold";
			const [first, second, third, strength] = controls;
			const intensity = gold ? third : second;
			speed = Math.fround(0.5 + (gold ? 1.5 * second : 4 * first));
			const strip = gold ? -5 : -4;
			const base = graph.stage({
				inputs: {
					inputImageTexture: 0,
					_MainTex: strip,
					maskTexture: -1,
					myfilter: 0,
				},
				uniforms: {
					alphaFactor: 1,
					offset: gold ? 0.08 : third * 0.1,
					luminance: intensity,
				},
				source: flashSource({ bytes: shaders[1], width, height, blend: 17 }),
			});
			const light = graph.stage({
				inputs: {
					inputImageTexture: base,
					myfilter: -2,
					myfilter_bg: -3,
					maskTexture: -1,
					_MainTex: strip - 1,
				},
				uniforms: { filterHow: intensity, offset: gold ? 0.03 : third * 0.1 },
				source: flashSource({
					bytes: shaders[0],
					width,
					height,
					filter: gold ? 1 : 0,
				}),
			});
			if (gold) {
				const behind = graph.stage({
					inputs: {
						myfilter: -4,
						mattingTex: -1,
						inputImageTexture: light,
						_MainTex: -7,
					},
					uniforms: { op: first, filterHow: strength, alphaFactor: 1 },
					source: flashSource({ bytes: shaders[3], width, height, filter: 1 }),
				});
				graph.stage({
					inputs: {
						inputImageTexture: behind,
						_MainTex: -8,
						oriImageTexture: light,
					},
					uniforms: { op: first, alphaFactor: 1 },
					source: flashSource({ bytes: shaders[2], width, height }),
				});
			}
			break;
		}
		case "rock": {
			const [intensity, distortion, rate, sharpenIntensity] = controls;
			const factor =
				((1 - 0.5 * sharpenIntensity) * 1280) / Math.max(width, height);
			const resized = graph.stage({
				width: Math.max(1, Math.floor(width * factor)),
				height: Math.max(1, Math.floor(height * factor)),
				inputs: { inputTex: 0 },
				uniforms: {},
				source: fragment({ bytes: shaders[3] }),
			});
			const sharp = graph.stage({
				inputs: { u_albedo: 0, inputTex: resized },
				uniforms: { sharpenIntensity },
				source: fragment({ bytes: shaders[1] }),
			});
			const phase = ({ seconds }: { seconds: number }) =>
				(Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * rate);
			const warp = graph.stage({
				inputs: { u_albedo: sharp, maskTex: -1 },
				uniforms: { intensity: distortion, u_ScreenParams: screen },
				source: fragment({ bytes: shaders[4], replace: { time: "qClock.x" } }),
				clock: (f) => [phase(f) / 6000],
			});
			const shake = graph.stage({
				inputs: { inputTex: warp },
				uniforms: { intensity, u_ScreenParams: screen },
				source: fragment({
					bytes: shaders[2],
					replace: { shakeTime: "qClock.x" },
				}),
				clock: (f) => [(phase(f) / 4) % 1],
			});
			graph.stage({
				inputs: { inputTex: shake },
				uniforms: { intensity },
				source: fragment({
					bytes: shaders[0],
					replace: { bounceTime: "qClock.x" },
				}),
				clock: (f) => [(phase(f) / 2) % 1],
			});
			break;
		}
		case "toon": {
			const [size, blur, color, filter, range] = controls;
			let base = graph.stage({
				inputs: { inputImageTexture: 0, inputImageTexture2: -3 },
				uniforms: { u_BlackField: 1 - range * 0.2, uniAlpha: 1 },
				source: fragment({ bytes: shaders[2] }),
			});
			for (const slot of [0, 3, 4, 5]) {
				base = graph.stage({
					inputs: { inputImageTexture: base },
					uniforms: {
						u_ScreenParams: screen,
						blurSize: blur,
						blurStep: 1,
						T: 24,
					},
					source: fragment({ bytes: shaders[slot] }),
				});
			}
			graph.stage({
				inputs: {
					myfilter: -3,
					oriImgTex: 0,
					inputImageTexture: base,
					colorLUT: -2,
					mattingTex: -1,
				},
				uniforms: {
					u_ScreenParams: screen,
					edgeSize: 4 * size,
					edge_high_ins: 0.7,
					grayIns: 1,
					stylize: filter,
					highlight: 1,
					edgeColor: color,
				},
				source: fragment({ bytes: shaders[1] }),
			});
			break;
		}
		case "spin": {
			const [radius, noise, angle] = controls;
			const merge = graph.stage({
				inputs: { inputImageTexture: 0, bgMaskTexture: -1 },
				uniforms: {
					u_ScreenParams: screen,
					_Angle: 6.28 - 12.56 * angle,
					radius,
				},
				source: fragment({ bytes: shaders[1] }),
			});
			graph.stage({
				inputs: { u_inputSrcMergeMatting: merge },
				uniforms: {},
				source: fragment({ bytes: shaders[0] })
					.replace(
						"uniform int lightNoise;",
						`#define lightNoise ${Math.floor(1 + 17 * noise)}\n`
					)
					.replace(
						"uniform int darkNoise;",
						`#define darkNoise ${Math.floor(1 + 86 * noise)}\n`
					),
			});
			break;
		}
		case "lateral": {
			const [rate, rotation, intensity] = controls;
			const angle = (rotation - 0.5) * 2;
			const axis = (angle > 0 ? angle - 1 : angle + 1) * Math.PI;
			const range = (0.5001 + 0.0499 * intensity) * 200 - 100;
			const spread = Math.ceil(Math.sqrt(range));
			const distance = range / spread;
			const mask = graph.stage({
				inputs: { inputImageTexture: 0, bgMask: -1 },
				uniforms: {},
				source: fragment({ bytes: shaders[1] }),
			});
			const blur = ({ slot }: { slot: number }) =>
				fragment({ bytes: shaders[slot] }).replace(
					/uniform int (u_RightBlur2?);/g,
					"#define $1 1\n"
				);
			const base = graph.stage({
				inputs: { inputImageTexture: mask },
				uniforms: {
					baseTexWidth: width,
					tanAngle: angle * Math.PI,
					y_indez: distance,
					GlowRange: spread,
				},
				source: blur({ slot: 3 }),
			});
			const horizontal = graph.stage({
				inputs: { inputImageTexture: base, oriImageTexture: mask },
				uniforms: {
					baseTexWidth: width,
					tanAngle: angle * Math.PI,
					y_indez: 4.2,
					GlowRange: Math.ceil(distance),
					alpha: intensity,
				},
				source: blur({ slot: 2 }),
			});
			graph.stage({
				inputs: { u_src: horizontal, inputTex: 0 },
				uniforms: { tanAngle: axis },
				source: fragment({
					bytes: shaders[0],
					replace: { u_position: "qClock.xy" },
				}),
				clock: ({ seconds }) => [
					((Math.round(seconds * 1e6) / 1e6) * (0.5 + 9.5 * rate)) % 1,
					0,
				],
			});
			break;
		}
	}
	function indices({ seconds }: { seconds: number }) {
		return "streams" in profile
			? profile.streams.map(({ fps, strips }) =>
					streamIndex({ seconds, speed, fps, frames: strips[0].frames })
				)
			: [];
	}
	return { ...graph, indices };
}
