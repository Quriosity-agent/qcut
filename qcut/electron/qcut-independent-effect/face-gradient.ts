import { cameraClock, type FlashControls } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { ease } from "./seek-keyframes.js";

function gradientFalloff({ speed }: { speed: number }) {
	const segment = { x1: 0, y1: 0, x2: 1, y2: 1 };
	const length = speed < 0.33 ? 1 : 1 - (0.5 * (speed - 0.33)) / 0.67;
	const end = speed < 0.33 ? (0.5 * (0.33 - speed)) / 0.32 : 0;
	return ({ fraction }: { fraction: number }) =>
		speed < 0.0098
			? 1
			: 1 -
				(1 - end) * ease({ segment, progress: Math.min(1, fraction / length) });
}

export function gradientMotion({ values }: Pick<FlashControls, "values">) {
	const [intensity = 1, , luminance = 0.4, speed] = values;
	// The two controllers start at different rates until the first speed event.
	const displacement = gradientFalloff({ speed: speed ?? 0.33 });
	const bloom =
		speed === undefined ? gradientFalloff({ speed: 0.333 }) : displacement;
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const point = {
				fraction:
					seekSeconds({ seconds }) / (Math.max(2.8, duration) + 0.000001),
			};
			const factor = displacement(point);
			const amount = 160 * intensity * factor;
			return [
				Math.min(64, amount),
				Math.max(1, amount / 64),
				luminance * (bloom === displacement ? factor : bloom(point)),
			];
		},
	});
}

export function faceGradientGraph({
	graph,
	width,
	height,
	values,
	coverage,
	shaders,
}: FlashControls & {
	graph: LayerGraph;
	coverage: number;
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 7) throw new Error("Invalid gradient mask materials.");
	const [, encode, blur, displace, key, soften, combine] = shaders;
	const [, strength = 0, , , x = 1, y = 0.32] = values;
	const motion = gradientMotion({ values });
	const ratio = 180 / Math.min(width, height);
	const small = {
		width: Math.max(1, Math.ceil(width * ratio)),
		height: Math.max(1, Math.ceil(height * ratio)),
	};
	let gradient = graph.stage({
		inputs: { u_InputTex: 0 },
		source: fragment({ bytes: encode }),
		uniforms: {},
	});
	for (const u_Angle of [0, 90]) {
		gradient = graph.stage({
			...small,
			source: fragment({ bytes: blur }),
			inputs: { u_InputTex: gradient },
			uniforms: {
				u_Angle,
				u_ScreenParams: screenParams(small),
				u_Strength: strength * 128,
			},
		});
	}
	const image = graph.stage({
		inputs: { u_MaskTex: gradient, u_FaceMaskTex: coverage, u_InputTex: 0 },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_Angle: 0,
			u_XScale: x,
			u_YScale: y,
		},
		source: fragment({
			bytes: displace,
			replace: { u_Amount: "qClock.x", u_Gap: "qClock.y" },
		}),
		clock: motion,
	});
	let glow = graph.stage({
		source: fragment({ bytes: key }),
		inputs: { mainTex: image },
		uniforms: { threshould: 0.439 },
	});
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	for (const angle of [0, 90, 0, 90]) {
		glow = graph.stage({
			...half,
			source: fragment({ bytes: soften }),
			inputs: { inputTex: glow },
			uniforms: {
				u_ScreenParams: [half.width, half.height],
				angle,
				blurSize: 2,
			},
		});
	}
	graph.stage({
		inputs: { inputTex: image, blurTex: glow },
		source: fragment({
			bytes: combine,
			replace: { glow_intensity: "qClock.z" },
		}),
		clock: motion,
		uniforms: {},
	});
}
