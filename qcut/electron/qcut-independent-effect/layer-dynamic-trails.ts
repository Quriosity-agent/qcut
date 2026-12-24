import type { SequencePlan } from "./layer-sequenced.js";
import type { FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { kineticGlow } from "./layer-kinetic.js";
import { trailsCamera } from "./layer-trails-camera.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";
import { layerSpeed } from "./layer-session.js";

const length = 90.000092;
export function trailsClock({ speed = 0.5 }: { speed?: number }) {
	const rate = layerSpeed({ speed });
	function at({ seconds, duration }: FrameTime) {
		const us = Math.round(seconds * 1e6);
		const time = (us / 1e6) % (3 / rate);
		const release = Math.max(
			0,
			Math.min(1, (Math.max(3e6, Math.round(duration * 1e6)) - us) / 5e5)
		);
		return {
			time: (time / 3) * rate * length,
			release,
			elapsed: Math.min(time, 1),
		};
	}
	// Both strips stop at one second of unscaled time and restart at the next camera loop.
	function images(f: FrameTime) {
		const { elapsed } = at(f);
		return [Math.floor(elapsed * 25), Math.floor(elapsed * 90)];
	}
	return { at, images };
}
export function dynamicTrails(plan: SequencePlan) {
	const {
		width,
		height,
		graph,
		animation,
		stages,
		values: [speed, distortion = 0.5, light = 1, intensity = 0.6],
	} = plan;
	const { at, images } = trailsClock({ speed });
	const read = layerAnimation({
		animation,
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	});
	const camera = trailsCamera({
		...plan,
		bytes: stages[0],
		at,
		read,
		intensity,
	});
	const base = camera({ index: 0 }),
		second = camera({ index: 1 });
	function blend({
		lower,
		top,
		bytes,
	}: {
		lower: number;
		top: number;
		bytes: Buffer;
	}) {
		return graph.stage({
			source: fragment({ bytes }),
			inputs: { inputTexture1: lower, inputTexture2: top, originalTexture: 0 },
			uniforms: { opacity: 1 },
		});
	}
	const mixed = blend({ lower: base, top: second, bytes: stages[1] });
	const scene = blend({
		lower: mixed,
		top: camera({ index: 2 }),
		bytes: stages[2],
	});
	const expose = read({ name: "ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_0" });
	const expose2 = read({ name: "ADBE_IE_5a1ff1b7caffac514aaba44_0001_5_3" });
	function exposure({
		layer,
		key,
		gain,
	}: {
		layer: number;
		key: typeof expose;
		gain: number;
	}) {
		return graph.stage({
			source: fragment({
				bytes: stages[3],
				replace: { u_Intensity: "qClock.x" },
			}),
			inputs: { u_InputTex: layer },
			uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1, use_linear_light: 0 },
			clock: (f) => {
				const p = at(f);
				return [key(p) * gain * light * p.release];
			},
		});
	}
	const lit = exposure({
		layer: exposure({ layer: scene, key: expose, gain: 1 }),
		key: expose2,
		gain: 0.7,
	});
	const threshold = read({ name: "ADBE_IE_4b0df5c7b7f7374f12ba496_0001_5_4" }),
		glow = read({ name: "ADBE_IE_4b0df5c7b7f7374f12ba496_0003_5_5" });
	const aura = kineticGlow({
		...plan,
		layer: lit,
		stages: stages.slice(4, 8),
		radius: 100,
		sourceAlpha: true,
		threshold: (f) => {
			const t = at(f);
			return 1 + (threshold(t) / 100 - 1) * t.release;
		},
		intensity: (f) => {
			const t = at(f);
			return glow(t) * light * t.release * 0.6;
		},
	});
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const opacity = read({ name: "ADBE_Opacity_4_2" });
	const mask = graph.stage({
		source: fragment({
			bytes: stages[8],
			replace: { danchu: "qClock.x", maskOpacity: "qClock.y" },
		}),
		inputs: { lightTexture: aura, _MainTex: -1, originalTexture: 0 },
		uniforms: { u_ScreenParams: screen, opacity: 1 },
		clock: (f) => {
			const t = at(f);
			return [t.release, 100 + (opacity(t) / 100 - 100) * t.release];
		},
	});
	let field = graph.stage({
		source: fragment({ bytes: stages[9], replace: { danchu: "qClock.x" } }),
		inputs: { _MainTex: -2 },
		uniforms: { u_ScreenParams: screen },
		clock: (f) => [at(f).release],
	});
	const w = Math.max(1, Math.floor(width / 4)),
		h = Math.max(1, Math.floor(height / 4));
	const reduced = [w, h, 1 + 1 / w, 1 + 1 / h];
	for (const bytes of stages.slice(10, 12)) {
		field = graph.stage({
			width: w,
			height: h,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: field },
			uniforms: { blurSize: 1, u_ScreenParams: reduced },
		});
	}
	const rippled = graph.stage({
		source: fragment({ bytes: stages[12], replace: { danchu: "qClock.x" } }),
		inputs: {
			inputImageTexture: mask,
			sdfImageTexture: field,
			originalTexture: 0,
		},
		uniforms: {
			u_ScreenParams: screen,
			stepIns: 1.8,
			waveIns: 0.95,
			distortionIns: distortion,
		},
		clock: (f) => [at(f).release],
	});
	const evolution = read({ name: "ADBE_IE_92959d1fb849aa97f8ff858_0004_0_1" });
	const size = read({ name: "ADBE_IE_92959d1fb849aa97f8ff858_0001_0_0" });
	const noise = turbulenceUniforms({ scale: 6.15, tile: 0 });
	const cloud = graph.stage({
		width: w,
		height: h,
		source: roundLattice({
			source: fragment({
				bytes: stages[13],
				replace: { u_Evolution: "qClock.x" },
			}),
		}),
		inputs: {},
		uniforms: {
			...noise,
			u_ScreenParams: reduced,
			u_Complexity: 3.6,
			u_Cycle: 300,
		},
		clock: (f) => {
			const t = at(f);
			return [(Math.abs(evolution(t)) * t.release) / 120];
		},
	});
	graph.stage({
		source: fragment({
			bytes: stages[14],
			replace: { u_Contrast: "qClock.x" },
		}),
		inputs: { inputImageTexture: rippled, noiseTexture: cloud },
		uniforms: { ...noise, u_ScreenParams: screen, u_fix_type: 1 },
		clock: (f) => {
			const t = at(f);
			return [
				(size({ time: t.time + 0.00001 * length }) / 100) *
					distortion *
					t.release,
			];
		},
	});
	return images;
}
