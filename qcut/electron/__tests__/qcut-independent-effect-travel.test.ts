// @vitest-environment node
import { describe, expect, it } from "vitest";
import { TRAVEL_PRESETS } from "../qcut-independent-effect/travel-presets.js";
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
		for (let i = 0; i < (kind === "camera-zoom" ? 4 : 1); i++) {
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
