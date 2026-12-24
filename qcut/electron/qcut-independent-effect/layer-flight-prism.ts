import { animated } from "./seek-imaging-stages.js";
import { fragment } from "./seek-graph.js";
import { layerSpeed } from "./layer-session.js";
import { flightClock } from "./layer-flight-clock.js";
import type { FrameTime } from "./layer-composition.js";
import type { FlightPlan } from "./layer-flight.js";

function prismChannels({
	animation,
	speed,
}: {
	animation?: Buffer | null;
	speed?: number;
}) {
	const glass = animated({ animation });
	const source = animation?.toString("utf8") ?? "";
	const [, second] = source.split(/\blocal\s+ae_attribute1\b/);
	if (!second) throw new Error("Missing camera animation table.");
	// The camera and glass have separate key tables with different frame counts.
	const table = "local ae_attribute" + second;
	const camera = animated({ animation: Buffer.from(table) });
	const rate = speed === 0 ? 0 : layerSpeed({ speed });
	const elapsed = ({ seconds }: FrameTime) =>
		(Math.round(seconds * 1e6) / 1e6) * rate;
	const progress = (f: FrameTime) => (elapsed(f) / 3) % 1;
	const clip = flightClock({});
	const fade = (f: FrameTime) => Math.min(1, Math.max(0, (1 - clip(f)) * 10));
	function channel({
		name,
		axis = 0,
		light = false,
	}: {
		name: string;
		axis?: number;
		light?: boolean;
	}) {
		const value = light
			? glass({ name, axis })
			: camera({ name: "ADBE_" + name, axis });
		return (f: FrameTime) => value({ frame: progress(f) * (light ? 48 : 208) });
	}
	return { progress, elapsed, fade, channel };
}
export function prismShake({
	graph,
	width,
	height,
	animation,
	values,
	stages: [lut, gray, blur, emboss, hsl, move, turbulent, glitch],
}: FlightPlan) {
	const [distortion = 0.8, shift = 0.6, strength, color = 0.6, speed] = values;
	const amplitude = strength === undefined ? 0.8 : strength * 2;
	const { progress, elapsed, fade, channel } = prismChannels({
		animation,
		speed,
	});
	const amount = channel({ name: "S_EmbossGlass", light: true });
	const alpha = channel({ name: "ADBE_Opacity", light: true });
	const offsetX = channel({ name: "Position_X" });
	const offsetY = channel({ name: "Position_Y" });
	const parent = channel({ name: "Position_Parent", axis: 1 });
	const scale = channel({ name: "Scale" });
	const rotation = channel({ name: "Rotate_Z" });
	const noise = channel({ name: "Turbulent_Displace_amount" });
	const evolution = channel({ name: "Turbulent_Displace_evolution" });
	const exposure = channel({ name: "Exposure" });
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const unit = 1080 / Math.min(width, height);
	const size = {
		width: Math.max(1, Math.floor(width * 0.75)),
		height: Math.max(1, Math.floor(height * 0.75)),
	};
	const filter = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { u_InputTex: 0, u_FilterTex: -1 },
		uniforms: { u_Alpha: 1 },
	});
	let mask = graph.stage({
		...size,
		source: fragment({ bytes: gray }),
		inputs: { u_InputTex: filter },
		uniforms: {},
	});
	const blurSource = fragment({ bytes: blur });
	for (const [count, step] of [
		[16, 1],
		[36, 5],
	])
		for (const angle of [0, 90])
			mask = graph.stage({
				...size,
				source: blurSource,
				inputs: { u_InputTex: mask },
				uniforms: {
					u_ScreenParams: screen,
					u_Angle: angle,
					u_Step: step,
					GLOWSAMPLE: count,
				},
			});
	const warped = graph.stage({
		source: fragment({ bytes: emboss, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: filter, u_MaskTex: mask },
		uniforms: {
			u_ScreenParams: screen,
			u_WarpRed: -1,
			u_WarpBlue: 1,
			u_Step: 15,
			u_SpecIns: 0.4,
			u_LightDir: [0.2, 0.8, 1],
			u_EyeDir: [0.5, 0.5, 1],
		},
		clock: (f) => [amount(f) * 0.5 * distortion * fade(f)],
	});
	const corrected = graph.stage({
		source: fragment({
			bytes: hsl,
			replace: { u_Alpha: "qClock.x", u_Saturation: "qClock.y" },
		}),
		inputs: { u_InputTex: warped, u_OriTex: 0 },
		uniforms: { u_Hue: 0, u_Luminescence: 1 },
		clock: (f) => [alpha(f) * 0.01 * fade(f), color * fade(f)],
	});
	const shifted = graph.stage({
		source: fragment({
			bytes: move,
			replace: {
				u_Offset: "qClock.xy",
				u_OffsetParent: "vec2(0.,qClock.z)",
				u_Scale: "qClock.w",
				u_RotateZ: "qExtra.x",
			},
		}),
		inputs: { u_InputTex: corrected },
		uniforms: { u_ScreenParams: screen, u_Anchor: [0.1875, 0.407] },
		clock: (f) => {
			const base = amplitude * fade(f);
			const gain = base * 1.25;
			return [
				Math.fround(((offsetX(f) - 650) / (width * unit)) * gain) * gain,
				Math.fround(-(offsetY(f) + 50) / (height * unit)) * gain,
				((parent(f) - 640) / (height * unit)) * base,
				1 + (scale(f) * 0.01 - 1) * base,
				rotation(f) * base,
			];
		},
	});
	// Metal rounds this lattice multiply-add once. Separate operations seed an unrelated noise field.
	const layer = graph.stage({
		source: fragment({
			bytes: turbulent,
			replace: { u_Range: "qClock.x", u_Evolution: "qClock.y" },
		}).replaceAll(/34\.532\+(evol\d)\*n2/g, "fma($1,n2,34.532)"),
		inputs: { inputImageTexture: shifted },
		uniforms: {
			u_ScreenParams: screen,
			u_Scale: [1, 1],
			u_Offset: [-0.5, -0.5],
			u_SubOffset: [0, 0],
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_Complexity: 1,
			u_Cycle: 0,
			u_Brightness: 0,
			u_Contrast: 0,
			u_Rotate: 0,
			u_SubRotate: 0,
			u_type: 0,
			u_fix_type: 0,
		},
		clock: (f) => [
			progress(f) > 92 / 208
				? (noise(f) / 1000) * (strength ?? 0.8) * 1.25 * fade(f)
				: 0,
			evolution(f) * 0.02,
		],
	});
	graph.stage({
		source: fragment({
			bytes: glitch,
			replace: {
				timer: "qClock.x",
				intensity: "qClock.y",
				horzIntensity: "qClock.z",
				u_ExpIntensity: "qClock.w",
			},
		}),
		inputs: { inputImageTexture: layer },
		uniforms: {
			yStep: 40,
			u_ExpOffset: 0,
			u_ExpGrayscaleCorrect: 1,
			swing: 5,
			GLITCH: 0.0599,
		},
		clock: (f) => {
			const t = progress(f) * 40;
			const p = fade(f);
			return [
				Math.floor(elapsed(f) / 0.05) / 40,
				Math.max(0, Math.min((t - 8) / 11, (40 - t) / 21)) * 0.8 * p,
				(shift - 0.5) * 2 * p,
				exposure(f) * amplitude * p,
			];
		},
	});
	return {};
}
