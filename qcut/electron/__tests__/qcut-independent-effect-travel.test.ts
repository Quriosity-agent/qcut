// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TRAVEL_PRESETS } from "../qcut-independent-effect/travel-presets.js";
import { cameraZoom } from "../qcut-independent-effect/travel-zoom.js";
import { createTravel } from "../qcut-independent-effect/travel.js";
const width = 37,
	height = 19;
const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
	i % 4 === 3 ? 255 : (i * 137 + 19) % 253
);
const positions = [
	1, 8, 10, 21, 64, 133, 202, 353, 489, 709, 962, 1992, 2080, 2094,
];
const reference = {
	"turn-view": [
		156, 103, 124, 112, 87, 24, 183, 66, 143, 0, 119, 227, 101, 248,
	],
	"spring-view": [
		168, 164, 185, 169, 100, 93, 167, 121, 74, 68, 73, 129, 159, 100,
	],
	"shake-view": [
		127, 132, 153, 137, 167, 197, 106, 71, 139, 178, 194, 128, 92, 160,
	],

	"radial-push": [
		144, 172, 181, 109, 168, 100, 151, 47, 138, 90, 62, 130, 132, 192,
	],
	"camera-zoom": [
		81, 154, 182, 93, 117, 138, 131, 212, 167, 133, 155, 114, 79, 181,
	],
	"ramp-view": [
		209, 133, 154, 84, 188, 199, 162, 67, 113, 177, 102, 171, 107, 177,
	],
	handheld: [213, 19, 40, 40, 183, 149, 50, 134, 159, 99, 137, 199, 92, 215],
	"impact-push": [
		157, 103, 126, 114, 183, 27, 118, 57, 218, 2, 3, 186, 100, 239,
	],
};
describe.each(TRAVEL_PRESETS)("$name", ({ kind }) => {
	const settings = { kind, width, height, values: [0.72, 0.34, 0.64, 0.42] };
	const draw = createTravel(settings);
	it("keeps camera sampling deterministic across a rewind", () => {
		const frame = { input, seconds: 1.23 };
		const out = draw(frame);
		draw({ input, seconds: 3.741 });
		expect(draw(frame)).toEqual(out);
		expect(positions.map((i) => out[i])).toEqual(reference[kind]);
	});
	it("preserves alpha and leaves the input intact", () => {
		const rgba = new Uint8Array(input);
		for (let i = 3; i < rgba.length; i += 4) rgba[i] = i % 227;
		const before = rgba.slice();
		const out = draw({ input: rgba, seconds: 0.22 });
		expect(rgba).toEqual(before);
		expect(out.filter((_, i) => i % 4 === 3)).toEqual(
			rgba.filter((_, i) => i % 4 === 3)
		);
	});
	it("responds to every advertised control", () => {
		const args = { input, seconds: 0.59 };
		for (
			let i = 0;
			i < (kind === "shake-view" ? 2 : kind === "camera-zoom" ? 4 : 1);
			i++
		) {
			const values = settings.values.map((v, j) => (i === j ? 0 : v));
			expect(createTravel({ ...settings, values })(args)).not.toEqual(
				draw(args)
			);
		}
	});
	it("rejects an invalid frame and timestamp", () => {
		expect(() => draw({ input, seconds: NaN })).toThrow(/frame/);
		expect(() => draw({ input: input.slice(4), seconds: 0 })).toThrow(/frame/);
		expect(() => createTravel({ ...settings, width: 0 })).toThrow(/dimensions/);
	});
});
it("keeps the handheld wave continuous beyond the composition period", () => {
	const draw = createTravel({ kind: "handheld", width, height });
	expect(draw({ input, seconds: 3.2 })).not.toEqual(
		draw({ input, seconds: 0.2 })
	);
});
it("repeats the push every 2.96 seconds without restarting the cold crop", () => {
	const draw = createTravel({ kind: "impact-push", width, height });
	expect(draw({ input, seconds: 3.46 })).toEqual(draw({ input, seconds: 0.5 }));
	expect(draw({ input, seconds: 2.96 })).not.toEqual(
		draw({ input, seconds: 0 })
	);
});

it("composites uncovered corners against the untransformed frame", () => {
	const draw = createTravel({ kind: "turn-view", width, height });
	const output = draw({ input, seconds: 1.92 });
	expect(output.slice(0, 4)).toEqual(input.slice(0, 4));
	expect(output).not.toEqual(input);
});
it("keeps the shake on wall time when the radial component is neutral", () => {
	const frame = { input, seconds: 0.76 };
	const render = ({ speed }: { speed: number }) =>
		createTravel({ kind: "shake-view", width, height, values: [speed, 0.5] })(
			frame
		);
	expect(render({ speed: 0 })).toEqual(render({ speed: 1 }));
	expect(render({ speed: 0 })).not.toEqual(input);
});
it.each([
	"turn-view",
	"spring-view",
	"shake-view",
] as const)("renders a one-pixel frame with %s", (kind) => {
	const draw = createTravel({ kind, width: 1, height: 1 });
	expect(draw({ input: new Uint8Array([51, 29, 71, 32]), seconds: 0 })).toEqual(
		new Uint8Array([51, 29, 71, 32])
	);
});

it("advances the radial push by ten microseconds per complete loop", () => {
	const draw = createTravel({ kind: "radial-push", width, height });
	const at = ({ seconds }: { seconds: number }) => draw({ input, seconds });
	expect(at({ seconds: 25 })).toEqual(at({ seconds: 1.00008 }));
	expect(at({ seconds: 25 })).not.toEqual(at({ seconds: 1 }));
});
it("keeps the shake on a complete three-second envelope", () => {
	const draw = createTravel({ kind: "shake-view", width, height });
	expect(draw({ input, seconds: 121 })).toEqual(draw({ input, seconds: 1 }));
});

it.each([
	{
		seconds: 0.921667,
		expected: [
			156, 121, 121, 165, 78, 182, 87, 173, 87, 130, 113, 95, 156, 199, 113, 78,
			113, 208, 87, 182, 43,
		],
	},
	{
		seconds: 0.928333,
		expected: [
			130, 94, 94, 137, 72, 151, 65, 144, 79, 94, 101, 58, 130, 173, 94, 65, 86,
			166, 72, 151, 36,
		],
	},
])("matches native turn highlights at $seconds seconds", ({
	seconds,
	expected,
}) => {
	const portrait = Uint8Array.from({ length: 25 * 41 * 4 }, (_, i) =>
		i % 4 === 3 ? 255 : (i * 137 + 19) % 31
	);
	const draw = createTravel({ kind: "turn-view", width: 25, height: 41 });
	const frame = draw({ input: portrait, seconds });
	const pixels = [0, 24, 500, 512, 524, 1000, 1024];
	expect(
		pixels.flatMap((i) => Array.from(frame.subarray(i * 4, i * 4 + 3)))
	).toEqual(expected);
});

it("keeps camera blur stable across last-bit differences in exp", () => {
	const width = 48,
		height = 64;
	const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
		i % 4 === 3 ? 255 : ((i % 7) * 18 + i * 23) % 255
	);
	const options = { width, height, input, time: 1, size: 0, h: 0.5, v: 0.5 };
	const expected = cameraZoom(options);
	const exp = Math.exp;
	const varied = vi
		.spyOn(Math, "exp")
		.mockImplementation((value) => exp(value) * (1 + Number.EPSILON));
	try {
		const actual = cameraZoom(options);
		expect(varied).toHaveBeenCalled();
		expect(actual).toEqual(expected);
	} finally {
		varied.mockRestore();
	}
});
