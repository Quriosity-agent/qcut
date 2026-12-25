import { layerGraph } from "./layer-composition.js";
import type { PORTRAIT_SEQUENCES } from "./portrait-sequence-presets.js";
import { fragment } from "./seek-graph.js";
import { streamIndex } from "./seek-stream.js";

type Profile = (typeof PORTRAIT_SEQUENCES)[number];
interface Options {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	profile: Profile;
}

function fill({
	width,
	height,
	scale = 1,
	dx = 0,
	dy = 0,
}: {
	width: number;
	height: number;
	scale?: number;
	dx?: number;
	dy?: number;
}) {
	const size = Math.max(width, height) * scale;
	return `((vUv-vec2(${0.5 + dx},${0.5 + dy}))*vec2(${width / size},${-height / size})+0.5)`;
}
function confettiUV({
	width,
	height,
	size,
}: {
	width: number;
	height: number;
	size: number;
}) {
	const ratio = width / height;
	const step = (from: number, to: number) => {
		const x = Math.max(0, Math.min(1, (ratio - from) / (to - from)));
		return x;
	};
	return fill({
		width,
		height,
		scale: 1 + size * 0.5,
		dx: 0.05 * (1 - step(9 / 16, 3 / 4)),
		dy: -0.1 * step(1, 4 / 3) - 0.15 * step(4 / 3, 16 / 9),
	});
}
function sprite({ bytes, uv }: { bytes: Buffer; uv: string }) {
	return fragment({ bytes }).replace(
		/#define (sucaiUV|v_uv1|uv1) vUv/g,
		`#define $1 ${uv}`
	);
}

export function portraitSequenceGraph({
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
		throw new RangeError("Invalid portrait sequence inputs.");
	const graph = layerGraph({ width, height });
	const controls = [
		profile.defaultValue,
		profile.secondaryDefault,
		...("extraControls" in profile
			? profile.extraControls.map((c) => c.defaultValue)
			: []),
	].map((value, i) => Math.fround(values[i] ?? value));
	const [a, b, c, d, e, f] = controls;
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const uv = fill({ width, height });
	let speed = 0.5 + 1.5 * a;
	function lut({ strength }: { strength: number }) {
		return graph.stage({
			inputs: { inputImageTexture: 0, inputImageTexture2: -2 },
			uniforms: { uniAlpha: strength },
			source: fragment({ bytes: shaders[1] }),
		});
	}
	switch (profile.layout) {
		case "confetti": {
			// This Lua clock reads the original slider, before the uniform rounds to float32.
			speed = 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
			const base = lut({ strength: d });
			graph.stage({
				inputs: { u_base: base, u_mask: -1, u_src1: -3, u_src2: -4 },
				uniforms: { u_opacity1: c, u_opacity2: c },
				source: sprite({
					bytes: shaders[0],
					uv: confettiUV({ width, height, size: b }),
				}),
			});
			break;
		}
		case "coins": {
			const back = graph.stage({
				inputs: {
					inputImageTexture: 0,
					myfilter: 0,
					_MainTex: -2,
					mattingMask: -1,
				},
				uniforms: { alphaFactor: b, filterHow: 1 },
				source: sprite({ bytes: shaders[0], uv }),
			});
			graph.stage({
				inputs: { inputImageTexture: back, oriImageTexture: 0, _MainTex: -3 },
				uniforms: { alphaFactor: b },
				source: sprite({ bytes: shaders[1], uv }),
			});
			break;
		}
		case "neon": {
			speed = Math.fround(a * 1.2);
			graph.stage({
				inputs: {
					inputImageTexture: 0,
					myfilter: -2,
					bgmask: -1,
					_MainTex: -3,
				},
				uniforms: {
					frontOffset: 80,
					backOffset: 50,
					frontScale: 1.07,
					backScale: 1,
					filterHow: b,
					alphaFactor: 1,
					u_ScreenParams: screen,
				},
				source: sprite({ bytes: shaders[0], uv })
					.replace(/uniform float iTime;/, "\n#define iTime qClock.x\n")
					.replace(/uniform int usefilter;/, "\n#define usefilter 1\n"),
				clock: ({ seconds }) => [seconds * speed],
			});
			break;
		}
		case "love": {
			speed = 1;
			const heart = graph.stage({
				inputs: { u_albedo: 0, u_MaskTex: -1, u_ImageTex: -2, _MainTex: -3 },
				uniforms: {
					u_ScreenParams: screen,
					u_LineWidth: b * 0.02,
					u_LineStrength: c,
					u_Offset: d,
					u_Alpha: a,
					u_ColorInner: [1, 0.786679626, 0.332810014, 1],
					u_ColorOutter: [1, 0, 0.897959173, 1],
				},
				source: sprite({ bytes: shaders[0], uv: "vec2(vUv.x,1.-vUv.y)" }),
			});
			graph.blend({ background: 0, foreground: heart });
			break;
		}
		case "sparkle": {
			const base = lut({ strength: b });
			const light = graph.stage({
				inputs: {
					_outputTex: base,
					originInputTex: base,
					maskTexture: -1,
					_MainTex: -3,
				},
				uniforms: { edgerange: 2.8, starThreshold: 15.7, maskThreshold: 0.516 },
				source: sprite({
					bytes: shaders[2],
					uv: `fract((vUv-.5)*vec2(${width / Math.min(width, height)},${height / Math.min(width, height)})+.5)`,
				}),
			});
			graph.stage({
				inputs: { u_OutputTex: light, u_InputTex: 0 },
				uniforms: {},
				source: fragment({ bytes: shaders[0] }),
			});
			break;
		}
		case "dissolve": {
			speed = Math.fround(1 + 3.5 * (values[1] ?? profile.secondaryDefault));
			const matte = graph.stage({
				inputs: { u_albedo: 0, u_mattingMask: -1 },
				uniforms: {},
				source: fragment({ bytes: shaders[0] }),
			});
			graph.stage({
				inputs: {
					u_inputTex: 0,
					u_mattingMask: -1,
					u_mattingTex: matte,
					u_maskTex: -2,
				},
				uniforms: { u_ScreenParams: screen, u_maskTextureSize: [800, 800] },
				source: fragment({
					bytes: shaders[1],
					replace: {
						u_maskOffsetRange: "qClock.xy",
						u_maskScale: "qClock.z",
						u_inputOffset: "qExtra.xy",
					},
				}),
				clock: ({ seconds, duration }) => {
					const fade = (1 - f) * 1.5;
					const position = Math.round(seconds * 1e6) / 1e6; // The reference reserves a three-second minimum segment, including 200 ms of detector preroll.
					const span = Math.max(2.8, duration);
					const ramp = Math.max(0.001, fade);
					const factor =
						span >= 2 * fade + 0.5
							? Math.max(
									0,
									Math.min(1, position / ramp, (span - position) / ramp)
								)
							: 1;
					return [
						(7 + 35 * a) * factor,
						(7 + 53 * a) * factor,
						1 + (e - 0.5) * factor,
						0,
						(c - 0.5) * 0.4 * factor,
						(d - 0.5) * 0.4 * factor,
					];
				},
			});
			break;
		}
	}
	function indices({ seconds }: { seconds: number }) {
		return profile.streams.map(({ fps, strips }) =>
			streamIndex({
				seconds,
				// AnimSeq.speed changes the clip duration before the seek.
				fps: profile.layout === "dissolve" ? Math.fround(fps * speed) : fps,
				speed: profile.layout === "dissolve" ? 1 : speed,
				frames: strips[0].frames,
			})
		);
	}
	return { ...graph, indices };
}
