import { flightClock } from "./layer-flight-clock.js";
import { flightViewport, cropSource } from "./layer-flight-viewport.js";
import { trackValue } from "./layer-keys.js";
import { fragment } from "./seek-graph.js";
import { flightCamera } from "./layer-flight-camera.js";
import type { FlightPlan } from "./layer-flight.js";
import type { FrameTime } from "./layer-composition.js";
function fall({ progress, span = 1 }: { progress: number; span?: number }) {
	return trackValue({
		keys: [{ start: 0, end: span, from: 1, to: 0, curve: [0.05, 0, 0, 1] }],
		time: progress,
	});
}
export function spiralFlight({
	graph,
	width,
	height,
	values,
	stages: [spiral, exposure, move],
}: FlightPlan) {
	const [
		speed = 1 / 3,
		light = 1,
		motion = 1,
		rotate = 1,
		x = 0.36,
		y = 0.42,
		blur = 1,
	] = values;
	const clock = flightClock({ speed });
	const progress = (f: FrameTime) => Math.min(1, clock(f));
	const intensity = (f: FrameTime) => fall({ progress: progress(f) });
	const amount = (f: FrameTime) =>
		fall({ progress: progress(f), span: 89.000091 / 90.000092 });
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: The authored angle uses four-place precision before viewport truncation.
	const angle = ((29 * 3.1415) / 180) * rotate;
	const dimensions = flightViewport({
		width,
		height,
		scale: (f) => 1 - 0.3 * Math.max(angle / 0.5, blur) * intensity(f),
	});
	const source = fragment({
		bytes: spiral,
		replace: {
			u_angle: "qClock.x",
			u_blurSize: "qClock.y",
			u_ScreenParams: "vec4(qClock.zw,1.,1.)",
		},
	}).replaceAll("(uv-center)", "(gl_FragCoord.xy/qClock.zw-center)");
	const rotated = graph.stage({
		source: cropSource({ source }),
		inputs: { inputImageTexture: 0 },
		uniforms: { centerX: x, centerY: y, outSize: 1.4, inSize: 0.8 },
		clock: (f) => [
			intensity(f) * angle,
			intensity(f) * 76 * blur,
			...dimensions(f),
		],
	});
	const layer = graph.stage({
		source: fragment({
			bytes: exposure,
			replace: { u_exposureIns: "qClock.x" },
		}).replace(
			"texture2D(inputImageTexture, uv)",
			"texture2D(inputImageTexture,clamp(uv*qClock.yz,vec2(.5),qClock.yz-.5)/vec2(textureSize(inputImageTexture,0)))"
		),
		inputs: { inputImageTexture: rotated },
		uniforms: {},
		clock: (f) => [amount(f) * 1.75 * light, ...dimensions(f)],
	});
	flightCamera({
		graph,
		width,
		height,
		layer,
		bytes: move,
		shutter: 1,
		startPhase: 1,
		samples: 50,
		clock: (f) =>
			[
				amount(f),
				fall({
					progress: Math.max(0, progress(f) - 1 / 90),
					span: 89.000091 / 90.000092,
				}),
			].flatMap((v) => {
				const gain = v * motion;
				return [19 * gain, 17 * gain, 10 * gain, 1 + 0.3 * gain];
			}),
	});
	return {};
}
