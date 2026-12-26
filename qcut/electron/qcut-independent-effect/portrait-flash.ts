import { attributeChannels } from "./ae-attributes.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { luaRandom } from "./lua-random.js";

interface Parameters {
	values: readonly (number | undefined)[];
	script: Buffer;
}

function pulseColor({ frame, cycle }: { frame: number; cycle: number }) {
	const offset = ((cycle * 4) % 50) + 3;
	const draw = ({ seed, skip = 2 }: { seed: number; skip?: number }) =>
		luaRandom({ seed: Math.trunc(seed), skip })();
	if (frame >= 12 && frame <= 15)
		return draw({ seed: ((offset * 4) % 50) + 3 });
	if (frame >= 17 && frame <= 19)
		return 1 - draw({ seed: ((offset * 22) % 24) + 3 });
	if (frame >= 32 && frame <= 33)
		return draw({ seed: ((offset * 4.2) % 65) + 1 });
	if (frame >= 36 && frame <= 38)
		return 1 - draw({ seed: ((offset * 14.2) % 6.5) + 9.2 });
	if (frame >= 40 && frame <= 43)
		return draw({ seed: ((offset * 1.2) % 16.5) + 9.2, skip: 3 });
	return 0;
}

export function flashEnvelope({ values, script }: Parameters) {
	const [speed = 0.33, color = 0, , intensity = 1, background = 0.8] = values;
	const rate = Math.fround(speed);
	const period =
		1.2333 * (rate < 0.33 ? 2 - rate / 0.33 : 1 - (0.5 * (rate - 0.33)) / 0.67);
	const { channel, at } = attributeChannels({ animation: script });
	const opacity = channel({ name: "ADBE_Opacity_0_0" });

	return ({ seconds }: { seconds: number }) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const t = (time % (period + 0.001)) / (period + 0.001);
		const progress = Math.floor(t * 37) / 37;
		const f = at({ progress });
		const alpha = f.time < 12 ? 0 : opacity(f) * 0.01;
		const hue =
			color < 0.001
				? pulseColor({ frame: f.time, cycle: Math.floor(time / period) })
				: color;
		return [hue, alpha * intensity, alpha * background];
	};
}

export function silhouetteFlash({
	width,
	height,
	values,
	script,
	shaders,
}: Parameters & { width: number; height: number; shaders: readonly Buffer[] }) {
	const graph = layerGraph({ width, height });
	const cut = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { inputTex: -1 },
		uniforms: {},
	});
	const w = Math.max(1, Math.floor(width * 0.5)),
		h = Math.max(1, Math.floor(height * 0.5));
	const envelope = flashEnvelope({ values, script });
	let first = true;
	const radiusSteps = Math.floor(150 * Math.fround(values[2] ?? 0.45));
	const spread = ({ radius }: { radius?: number }) => {
		const axis = ({
			source,
			angle,
			index,
		}: {
			source: number;
			angle: number;
			index: number;
		}) =>
			graph.stage({
				width: w,
				height: h,
				source: fragment({ bytes: shaders[index] }).replace(
					"uniform int GLOWSAMPLE;",
					"\n#define GLOWSAMPLE int(qClock.x)\n"
				),
				inputs: { u_InputTex: source },
				uniforms: {
					u_Angle: angle,
					u_Steps: 1,
					u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
				},
				clock: () => [radius ?? (first ? 100 : radiusSteps)],
			});
		return axis({
			source: axis({ source: cut, angle: 0, index: 1 }),
			angle: 90,
			index: 2,
		});
	};
	const core = spread({ radius: 20 }),
		glow = spread({});
	graph.stage({
		source: fragment({
			bytes: shaders[3],
			replace: {
				color_range: "qClock.x",
				mat_alpha: "qClock.y",
				mat_blur_alpha: "qClock.z",
			},
		}),
		inputs: { inputTex: 0, matTex: core, matBlurTex: glow, brightColorTex: -2 },
		uniforms: { bright_flag: 0, Saturation: 1, Lightness: 1 },
		clock: (f) => {
			first = false;
			return envelope(f);
		},
	});
	return { ...graph, indices: () => ({ streams: [], clips: [] }) };
}
