import { hostTimestamp } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_OVERLAYS } from "./portrait-overlay-presets.js";

type Overlay = (typeof PORTRAIT_OVERLAYS)[number];

interface OverlayOptions {
	width: number;
	height: number;
	frameRate: number;
	profile: Overlay;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}

export function portraitOverlayGraph({
	width,
	height,
	frameRate,
	profile,
	values,
	shaders,
	script,
}: OverlayOptions) {
	const pulse = profile.kind === "sound-wave";
	const text = script.toString("utf8");
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		shaders.length !== (pulse ? 3 : 2) ||
		!text.includes(pulse ? "handlePostprocessing" : "waiquan") ||
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid portrait animation inputs.");
	const graph = layerGraph({ width, height });
	const {
		fps,
		strips: [{ frames }],
	} = profile.streams[0];
	const length = frames / fps;
	const speed = pulse ? 1 : 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
	const hue = values[pulse ? 0 : 1] ?? 1;

	function at({ seconds }: { seconds: number }) {
		// The animator adds a rounded frame delta before subtracting the detector’s
		// 200 ms preroll. Reordering those operations changes exact loop boundaries.

		const current = hostTimestamp({ seconds });
		const step =
			seconds === 0
				? 0
				: current - hostTimestamp({ seconds: seconds - 1 / frameRate });
		const position =
			((current + step - 0.2) * speed) % (length + (pulse ? 0 : 1));
		const local = position - (pulse ? 0 : 0.5);
		const visible = local >= 0 && local < length;
		// Hidden sequences seek to zero. Showing at exactly zero retains the automatic frame step.
		const sample = local === 0 && !pulse ? step : local;
		const index = visible
			? Math.floor((sample * frames) / Math.fround(length) + 1e-6) % frames
			: 0;
		return { visible, index, position };
	}
	const first = graph.stage({
		inputs: { _MainTex: -2, mattingTex: -1 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			fullBlendTexSize: [720, 1280],
			_h: hue,
			mattingValue: 0,
		},
		source: fragment({
			bytes: shaders[0],
			replace: { alphaFactor: "qClock.x" },
		}),
		clock: (f) => [Number(at(f).visible)],
	});
	const composite = graph.stage({
		inputs: { mainTexture: 0, inputTex: first },
		uniforms: {},
		source: fragment({ bytes: shaders[shaders.length - 1] }),
	});
	if (pulse)
		graph.stage({
			inputs: { inputImageTexture: composite, oriTexture: 0 },
			uniforms: {
				imageWidth: width,
				imageHeight: height,
				blurRadius: 13,
				uScanLineJitter_x: 0.03,
				uScanLineJitter_y: 0.9,
				uHorizontalShake: 0,
				uTimeStamp: 0,
			},
			source: fragment({
				bytes: shaders[1],
				replace: { blurStep: "qClock.xy" },
			}).replace(
				/uniform\s+int\s+inputType\s*;/,
				"\n#define inputType int(qClock.z)\n"
			),
			clock: (f) => {
				const { position } = at(f);
				const angle = ((position - 0.2) / (length - 1.2)) * Math.PI * 8;
				return [3 * Math.sin(angle), 0, position > 0.2 ? 2 : 1];
			},
		});
	return { ...graph, at };
}
