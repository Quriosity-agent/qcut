import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { attributeChannels } from "./ae-attributes.js";
import type { CloneOptions, CloneUpdate } from "./portrait-clone.js";

export function twinMotion({
	script,
	values,
}: Pick<CloneOptions, "script" | "values">) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid twin motion controls.");
	const [speed = 0.3, blur = 0.5, intensity = 0.5] = values;
	const { channel, at } = attributeChannels({
		animation: script,
		subdivisions: 14,
		fromZero: true,
	});
	const amountAt = channel({ name: "ADBE_Motion_Blur_0002_1_1" });
	const left = channel({ name: "ADBE_Position_1_2" });
	const top = channel({ name: "ADBE_Position_1_2", axis: 1 });
	const right = channel({ name: "ADBE_Position_2_4" });
	const bottom = channel({ name: "ADBE_Position_2_4", axis: 1 });
	const jitter = channel({ name: "ADBE_Position_0_0", axis: 1 });
	const rate = Math.fround(speed) + 0.03333;
	let samples = 0;
	return ({ seconds }: { seconds: number }) => {
		const t = Math.round(seconds * 1e6) / 1e6;
		const progress = (t % (1 / rate)) * rate;
		const frame = at({ progress });
		const amount = amountAt(frame),
			shake = jitter(frame);
		const x1 = left(frame),
			x2 = right(frame),
			y1 = top(frame),
			y2 = bottom(frame);
		const tile = (shake / 640 - 1) * 2 * Math.fround(intensity);
		// The blur component consumes the amount written by the previous update.
		const result = [x1, y1, x2, y2, tile, samples];
		samples = Math.floor(Math.max(amount * 2 * Math.fround(blur), 0));
		return result;
	};
}

export function twinGraph({
	width,
	height,
	shaders,
	script,
	values,
}: CloneOptions) {
	const graph = layerGraph({ width, height });
	const motion = twinMotion({ script, values });
	let current: number[] = [];
	const clock = () => current;
	const pair = graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: {
				inputWidth: "qClock.x",
				inputHeight: "qClock.y",
				inputWidth2: "qClock.z",
				inputHeight2: "qClock.w",
			},
		}),
		inputs: { inputInt_3: -1, inputInt: 0 },
		uniforms: {},
		clock,
	});
	const soft = graph.stage({
		source: fragment({
			bytes: shaders[1],
			replace: { glowsampleg: "qExtra.y", tile_centr: "qExtra.xx" },
		}),
		inputs: { u_InputTex1: pair },
		uniforms: {
			u_Steps: 1,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_Angle: 0,
		},
		clock,
	});
	graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: { tile_centr: "qExtra.x" },
		}),
		inputs: { inputInt: 0, inputInt_3: soft },
		uniforms: {},
		clock,
	});
	return {
		...graph,
		update: ({ seconds }: CloneUpdate) => {
			current = motion({ seconds });
		},
	};
}
