import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import { referenceSize } from "./layer-blur.js";
import type { FrameTime } from "./layer-composition.js";
import type { FlightPlan } from "./layer-flight.js";

import { layerElapsed } from "./layer-session.js";
import { finishComposite } from "./source-composite.js";
import type { EffectSession } from "./session.js";

const curtainEnd = 1.05;
function curtainSpeed({ speed }: { speed?: number }) {
	return speed === undefined ? 1 : 0.425 + 2.5 * speed;
}

// After the opening, only the source-over with the original frame remains.
export function curtainSession({
	renderer,
	speed,
}: {
	renderer: EffectSession;
	speed?: number;
}): EffectSession {
	const rate = curtainSpeed({ speed });
	return {
		async draw(frame) {
			const output = await renderer.draw(frame);
			if (layerElapsed({ seconds: frame.seconds, speed: rate }) <= curtainEnd)
				return output;
			return finishComposite({
				input: frame.input,
				output:
					output.buffer === frame.input.buffer
						? Uint8Array.from(output)
						: output,
				coverage: "premultiplied",
			});
		},
		close: () => renderer.close(),
	};
}

export function glowCurtain({
	graph,
	width,
	height,
	animation,
	values: [texture, speed, light, color = 0.5, blur],
	stages: [
		key,
		horizontal,
		vertical,
		glow,
		split,
		blend,
		noise,
		displace,
		direction,
		gaussianX,
		gaussianY,
		cross,
		combine,
	],
}: FlightPlan) {
	const read = layerAnimation({ animation });
	const zoom = read({ name: "AE_Transform_22-trs#scale#vector" });
	const flare = read({ name: "AdjustGlow_78-effect0#glowIntensity#number" });
	const evolve = read({
		name: "lumi_turbulent_spectrum_80-effect0#evolution#number",
	});
	const steps = read({ name: "LumiDirectionBlur_83-effect0#steps#number" });
	const opacity = ({ id }: { id: number }) => {
		const sample = read({ name: "AE_Transform_" + id + "-trs#opacity#number" });
		return (f: FrameTime) => sample(f) / 100;
	};
	const gain = light === undefined ? 1 : light * 2;
	const threshold = light === undefined ? 0.6 : 0.6 * (2 - 1.5 * light);
	const soften = blur === undefined ? 1 : blur * 2;
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const reduced = {
		width: Math.max(1, Math.floor(width * 0.75)),
		height: Math.max(1, Math.floor(height * 0.75)),
	};
	const small = [
		reduced.width,
		reduced.height,
		1 + 1 / reduced.width,
		1 + 1 / reduced.height,
	];
	function mix({
		base,
		layer,
		mode = 0,
	}: {
		base: number;
		layer: number;
		mode?: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: blend }),
			inputs: { u_SourceTexture: layer, u_BaseTexure: base },
			uniforms: { u_NeedBlend: 1, u_BlendMode: mode },
		});
	}
	function separate({ layer, x, y }: { layer: number; x: number; y: number }) {
		return graph.stage({
			source: fragment({ bytes: split }),
			inputs: { inputImageTexture: layer },
			uniforms: { offset_x: x * color * 0.4, offset_y: y * color * 0.4 },
		});
	}
	const base = graph.place({
		layer: 0,
		pose: (f) => ({ scale: zoom(f) / 100 }),
	});
	const highlights = graph.stage({
		source: fragment({ bytes: key }),
		inputs: { u_inputTexture: 0 },
		uniforms: { u_threshold: threshold, u_glowColors: 0 },
	});
	const hazy = graph.stage({
		...reduced,
		source: fragment({ bytes: horizontal }),
		inputs: { u_inputTexture: highlights },
		uniforms: { u_ScreenParams: small, u_sigma: 4, u_horzR: 50 },
	});
	const spread = graph.stage({
		...reduced,
		source: fragment({ bytes: vertical }),
		inputs: { u_inputTexture: hazy },
		uniforms: { u_ScreenParams: small, u_sigma: 4, u_vertR: 50 },
	});
	const turbulence = graph.stage({
		source: fragment({ bytes: noise, replace: { u_Evolution: "qClock.x" } }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_Complexity: 6,
			u_Cycle: 300,
			u_Brightness: 0,
			u_Contrast: 0.01,
			u_Scale: [0.141, 3.04],
			u_Offset: [-0.25, -0.22],
			u_Rotate: 0,
			u_SubImpact: 0.6,
			u_SubScale: 0.56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
		},
		clock: (f) => [evolve(f) / 120],
	});
	let result = base;
	for (const moving of [true, false]) {
		// The glow target multiplies alpha into every output channel, including alpha itself.
		const bright = graph.stage({
			sourceAlpha: true,
			source: fragment({ bytes: glow, replace: { u_intensity: "qClock.x" } }),
			inputs: { u_inputTexture: 0, u_blurTexture: spread },
			uniforms: {
				u_colorA: [1, 1, 1],
				u_colorB: [1, 1, 1],
				u_show: 0,
				u_glowColors: 0,
				u_blendMode: 0,
				u_colorLoops: 1,
				u_colorPhase: 0,
				u_midpoint: 0.5,
			},
			clock: (f) => [gain * (moving ? flare(f) : 1)],
		});
		const chroma = separate({
			layer: bright,
			x: moving ? 0.72 : 0.27,
			y: moving ? 0.92 : 0.6,
		});
		const delta = mix({
			base: mix({ base: 0, layer: chroma, mode: moving ? 0 : 27 }),
			layer: 0,
			mode: 22,
		});
		const warp = graph.stage({
			source: fragment({ bytes: displace }),
			inputs: {
				u_InputTexture: delta,
				u_horizontalImage: turbulence,
				u_verticalImage: moving ? turbulence : -1,
			},
			uniforms: {
				u_ScreenParams: screen,
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalIntensity: 0,
				u_verticalIntensity: 0.26,
				u_horizontalType: 0,
				u_verticalType: 0,
				u_edgeType: moving ? 0 : 1,
			},
		});
		const displaced = graph.place({
			layer: warp,
			pose: { opacity: texture === undefined ? 0.42 : texture * 0.5 },
		});
		const combined = mix({ base: delta, layer: displaced });
		const trail = graph.stage({
			source: fragment({ bytes: direction, replace: { u_Steps: "qClock.x" } }),
			inputs: { u_InputTexture: combined },
			uniforms: {
				u_ScreenParams: screen,
				u_Angle: 90,
				u_Sample: 50 * soften,
				u_ExpandFlag: 0,
				u_mirrorEdge: 0,
			},
			clock: (f) => [moving ? steps(f) : 6],
		});
		const alpha = opacity({ id: moving ? 94 : 53 });
		const layer = graph.place({
			layer: mix({ base: combined, layer: trail }),
			pose: (f) => {
				const scale = zoom(f) / 100;
				return {
					scale,
					x: 0.5 + (19.131 * scale) / 1080,
					y: 0.5 - (34.011 * scale) / 1920,
					opacity: alpha(f),
				};
			},
		});
		result = mix({ base: result, layer, mode: 1 });
	}
	let soft = separate({ layer: result, x: 0.86, y: 0.54 });
	const amount = blur === undefined ? 30 : blur * 100;
	const size = referenceSize({ width, height });
	for (const axis of ["X", "Y"]) {
		const step = size / (axis === "X" ? width : height) / 1000;
		soft = graph.stage({
			source: fragment({ bytes: axis === "X" ? gaussianX : gaussianY }),
			inputs: { u_inputTexture: soft },
			uniforms: {
				["u_sample" + axis]: amount,
				["u_sigma" + axis]: (amount * step) / 2.5,
				["u_step" + axis]: step,
				u_borderType: 0,
				u_inverseGammaCorrection: 1,
				u_gamma: 2.2,
				u_blurAlpha: 1,
			},
		});
	}
	function overlay({
		base,
		layer,
		id,
	}: {
		base: number;
		layer: number;
		id: number;
	}) {
		const alpha = opacity({ id });
		return mix({
			base,
			layer: graph.place({ layer, pose: (f) => ({ opacity: alpha(f) }) }),
		});
	}
	const veil = overlay({ base: result, layer: soft, id: 19 });
	function streak({ angle, radius }: { angle: number; radius: number }) {
		const strength = radius * soften;
		return graph.stage({
			...reduced,
			source: fragment({ bytes: cross }),
			inputs: { u_InputTex: veil },
			uniforms: {
				u_ScreenParams: small,
				u_Angle: angle,
				u_Strength: strength,
				u_Steps: 2.8,
				u_Repeat: 1,
				u_SAMPLETIIMES: Math.floor(strength),
			},
		});
	}
	const crossed = graph.stage({
		source: fragment({ bytes: combine }),
		inputs: {
			u_HorizontalTex: streak({ angle: 0, radius: 13 }),
			u_VerticalTex: streak({ angle: 90, radius: 7 }),
		},
		uniforms: { u_BLEND_MODE: 0 },
	});
	overlay({ base: veil, layer: crossed, id: 145 });
	return {
		duration: Number.MAX_VALUE,
		activeUntil: curtainEnd,
		initialSpeed: curtainSpeed({ speed }),
	};
}
