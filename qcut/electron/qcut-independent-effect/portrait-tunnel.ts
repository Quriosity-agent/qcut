import { attributeChannels } from "./ae-attributes.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import type { PulseOptions } from "./portrait-pulse.js";
import { ribbonCenter } from "./portrait-ribbon.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

const names = [
	"first",
	"second",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"third",
];
const interval = 5 / 30;
const cycle = 35 / 30;
const cycleHigh = Math.fround(cycle);

function cyclePosition({ time }: { time: number }) {
	// Lua subtracts the product in one rounding. Losing its low bits can
	// leave a layer visible for an extra frame at the reset boundary.
	const laps = Math.floor(time / cycle);
	return time - laps * cycleHigh - laps * (cycle - cycleHigh);
}

export function tunnelMotion({
	values,
	script,
}: Pick<PulseOptions, "values" | "script">) {
	const [rate = 1, number = 1] = values;
	const linear = rate * (0.25 / 0.33);
	const speed =
		linear > 0.25 ? 0.25 + (linear - 0.25) * (15 / 65) : Math.max(0.1, linear);
	const count = Math.floor(number / 0.1);
	const loop = (34 + (count - 2) * 5) / 30 + (10 / 30) * (0.33 / speed);
	const { at, channel } = attributeChannels({
		animation: script,
		fromZero: true,
		subdivisions: 14,
	});
	const outer = channel({ name: "ADBE_Scale_12_6" });
	const intro = channel({ name: "ADBE_Scale_20_9" });
	return ({ seconds }: { seconds: number }) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid tunnel timestamp.");
		const time = seekSeconds({ seconds });
		const clock = time % loop;
		const result = new Float32Array(24);
		for (let i = 0; i < names.length; i++) {
			if (!count && (i < 2 || i > 8)) {
				result[2 * i] = 1;
				continue;
			}
			const delay = count ? (count - (10 - i)) * interval : ((i - 2) * 5) / 30;
			const elapsed = count
				? Math.max(0, clock - delay)
				: cyclePosition({ time: Math.max(0, time - delay) });
			const progress = elapsed * (count ? speed : Math.max(0.12, speed));
			result[2 * i] = outer(at({ progress })) / 100;
			result[2 * i + 1] = Number(
				(!count || count >= 10 - i) && elapsed * speed <= interval
			);
		}
		const age = Math.max(0, clock - (count - 1) * interval);
		result[20] = count ? intro(at({ progress: age * speed })) / 100 : 1;
		result[21] = Number(!count || result[0] <= 1 || result[20] >= 1);
		result[22] = count ? 0 : Math.floor(Math.max(0, time - 1) / interval) % 7;
		return result;
	};
}

function tunnelComposite({ bytes }: { bytes: Buffer }) {
	const replace: Record<string, string> = {
		pivot: "qClock.xy",
		forthSize: "qPlanes[5].x",
		inputTexReset: "qPlanes[5].y",
		changeNum: "qPlanes[5].z",
	};
	for (const [index, key] of names.entries()) {
		const pair = "qPlanes[" + Math.floor(index / 2) + "]";
		replace[key + "Size"] = pair + (index % 2 ? ".z" : ".x");
		replace[key + "Reset"] = pair + (index % 2 ? ".w" : ".y");
	}
	const source = Buffer.from(
		bytes.toString("utf8").replace(/\btexture\b/g, "qSampler")
	);
	return fragment({ bytes: source, replace }).replace(
		"out vec4 pixel;",
		"out vec4 pixel;\nuniform vec4 qPlanes[6];"
	);
}

export function portraitTunnel(options: PulseOptions) {
	const { width, height, shaders, readMask } = options;
	if (!readMask) throw new Error("Missing tunnel mask.");
	const graph = layerGraph({ width, height });
	const mask = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { mask: -1, contour: 0, u_albedo: 0 },
		uniforms: { outputType: 0, maskAlpha: 0, maskColor: [1, 0.99999, 0.99999] },
	});
	const filter = {
		u_ScreenParams: screenParams({ width, height }),
		normSize: 240,
		kernelSize: 0.6,
		channel: 1,
	};
	const horizontal = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: mask },
		uniforms: filter,
	});
	const vertical = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { inputImageTexture: horizontal, inputImageTexture0: mask },
		uniforms: filter,
	});
	const edge = graph.stage({
		source: fragment({
			bytes: Buffer.from(shaders[3].toString().replace(/\bpixel\b/g, "qTexel")),
		}),
		inputs: { inputImageTexture: vertical, oriImageTexture: mask },
		uniforms: filter,
	});
	const inverse = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { inputImageTexture: edge },
		uniforms: {},
	});
	const plane = ({ index, alpha }: { index: number; alpha: number }) =>
		graph.stage({
			source: fragment({ bytes: shaders[index] }),
			inputs: { inputImageTexture: 0, bgMask: alpha },
			uniforms: {},
		});
	const person = plane({ index: 5, alpha: edge });
	const background = plane({ index: 6, alpha: inverse });
	graph.stage({
		source: tunnelComposite({ bytes: shaders[7] }),
		inputs: { inputTexture: 0, personTexture: person, bgTexture: background },
		uniforms: {},
		samples: [
			{ name: "qPlanes", width: 4, count: 6, sample: tunnelMotion(options) },
		],
		clock: () => ribbonCenter(readMask()),
	});
	return graph;
}
