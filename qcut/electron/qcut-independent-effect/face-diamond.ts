import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice } from "./seek-turbulence.js";

export function diamondControls({ controls }: { controls: readonly number[] }) {
	if (controls.length !== 6) throw new Error("Incomplete diamond controls.");
	const [filter, range, color, blur, speed] = controls;
	const cutoff =
		range < 0.45 ? (0.8 * range) / 0.45 : 0.8 + (0.2 * (range - 0.45)) / 0.55;
	const scale = 0.5 + 0.5 * range;
	const density =
		scale < 0.56
			? (0.17 * scale) / 0.56
			: 0.17 + (0.83 * (scale - 0.56)) / 0.44;
	return {
		filter,
		blur,
		colorbar: 1 - color,
		spread: 2.5 * range,
		threshold: 1 - 0.45 * cutoff,
		noiseSize: 1.5 - 1.25 * scale,
		density: 10 - 5.4 * density,
		rate: 0.1 + 0.8 * speed,
	};
}

export function diamondClock({ rate }: { rate: number }) {
	const fade = ({ seconds, speed }: { seconds: number; speed: number }) =>
		Math.max(0, 1 - (seconds * speed) / 1.75) ** 4;
	return {
		composite({ seconds, duration }: FrameTime) {
			const span = Math.max(2.8, duration);
			return [
				Math.max(0, 1 - seconds / span),
				Math.max(span, 8),
				10 * seconds,
				fade({ seconds, speed: rate + 0.1 }),
			];
		},
		zoom: ({ seconds }: FrameTime) => [fade({ seconds, speed: rate })],
	};
}

interface Surface {
	graph: LayerGraph;
	width: number;
	height: number;
	coverage: number;
	controls: readonly number[];
	shaders: readonly Buffer[];
}

// Uncovered pixels in the native multiply target have a white background.
function whiteExterior({ source }: { source: string }) {
	return source.replace(
		/(vec4\s+face\s*=\s*texture2D\(faceTexture,\s*uv\);)/,
		"$1 face.rgb+=1.-face.a;"
	);
}

export function diamondBokeh({
	graph,
	width,
	height,
	coverage,
	controls,
	shaders,
}: Surface) {
	if (shaders.length !== 12) throw new Error("Incomplete diamond shaders.");
	const [
		,
		filter,
		light,
		soften,
		composite,
		horizontal,
		vertical,
		first,
		second,
		third,
		last,
		vertex,
	] = shaders;
	const effect = diamondControls({ controls });
	const clock = diamondClock(effect);
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const matte = -12;
	const footage = -13;
	const subjects = graph.stage({
		...half,
		source: fragment({ bytes: filter, replace: { progressIns: "qClock.x" } }),
		inputs: { oriInputTex: 0, maskTex: matte, bgFilter: -4 },
		uniforms: { filterIns: effect.filter, bright_threshold: effect.threshold },
		clock: clock.composite,
	});
	const highlights = graph.stage({
		...half,
		source: whiteExterior({
			source: roundLattice({
				source: fragment({
					bytes: light,
					replace: { u_Evolution: "qClock.x", iTime: "qClock.y" },
				}),
			}),
		}),
		inputs: {
			inputImageTexture: 0,
			colTex: -5,
			mattingTexture: matte,
			faceTexture: coverage,
		},
		uniforms: {
			u_ScreenParams: screenParams(half),
			blurIns: effect.spread,
			colorbar: effect.colorbar,
			treshold1: -0.4,
			treshold2: 1,
			u_Cycle: 0.6,
			u_Complexity: 1.2,
			u_SubImpact: 2.3,
			u_SubScale: -1.34,
			u_SubRotate: 2.2,
			u_SubOffset: [0, 0],
			u_Brightness: -0.05,
			u_Contrast: 1,
		},
		clock: ({ seconds }) => [seconds, seconds * 0.2],
	});
	let blurred = highlights;
	const source = fragment({ bytes: soften });
	for (const blurIns of [1, 1.5, 2]) {
		for (const axis of [
			[1.32, 0],
			[0, 1.32],
		]) {
			blurred = graph.stage({
				...quarter,
				source,
				inputs: { inputImageTexture: blurred },
				uniforms: {
					u_ScreenParams: screenParams(quarter),
					blurIns,
					u_blurAdjust: axis,
				},
			});
		}
	}
	const pair = pairedShaders({
		fragment: composite,
		vertex,
		replace: {
			progressIns: "qClock.x",
			totaltime: "qClock.y",
			iTime: "qClock.z",
			timeIntensity: "qClock.w",
		},
	});
	const bloom = graph.stage({
		...pair,
		source: whiteExterior(pair),
		clock: clock.composite,
		inputs: {
			oriInputTex: 0,
			bgFilter: -6,
			faceTexture: coverage,
			colTex1: -5,
			inputHighlight: highlights,
			colTex: -7,
			noiseTexture: -8,
			hlTexture: subjects,
			inputTex5: blurred,
			_MainTex: footage,
		},
		uniforms: {
			filterIns: effect.filter,
			colorbar: effect.colorbar,
			u_scale_noise: effect.noiseSize,
			mixColIns: 0.86,
			u_density_noise: effect.density,
			u_intensity_noise: 300,
			u_blurAdjust: -0.3,
			u_intensity: 0.5,
			sat_value: 0.28,
		},
	});
	const small = { u_ScreenParams: screenParams(half) };
	const lines = graph.stage({
		...half,
		source: fragment({ bytes: horizontal }),
		inputs: { inputTexture: bloom },
		uniforms: {
			...small,
			horzR: 0.5,
			timeIntensity: 0,
			numIntensity: effect.blur,
			blurIns: 1,
		},
	});
	const replace = { timeIntensity: "qClock.x" };
	let input = graph.stage({
		...half,
		source: fragment({ bytes: vertical, replace }),
		clock: clock.zoom,
		inputs: { inputTexture: lines, filterTex: -9, noiseTex: -10 },
		uniforms: {
			...small,
			vertR: 0.5,
			numIntensity: effect.blur,
			blurIns: 0.22,
			noiseIns: 0.22,
			filterIns: 0,
		},
	});
	for (const bytes of [first, second, third, last]) {
		const size = bytes === last ? { width, height } : half;
		input = graph.stage({
			...size,
			source: fragment({ bytes, replace }),
			clock: clock.zoom,
			inputs: { u_albedo: input, sucaiTex: -11 },
			uniforms: {
				u_ScreenParams: screenParams(size),
				blurIntensity: 23 * effect.blur,
				random_noise: 0.2,
				lightIns: 2.25,
			},
		});
	}
}
