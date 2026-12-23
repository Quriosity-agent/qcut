// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createChannel } from "../qcut-independent-effect/channel.js";

const width = 25,
	height = 21;
const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
	i % 4 === 3 ? 255 : ((i % 7) * 18 + i * 23) % 255
);
function sample({ frame }: { frame: Uint8Array }) {
	return [0, 1, 2, 65, 128, 229, 705, 849, 1002].map((i) => frame[i]);
}

describe("turbulent exposure and two-pass Gaussian blur", () => {
	it("distinguishes a missing blur event from a supplied slider midpoint", () => {
		const settings = { kind: "soft-blur", width, height } as const;
		const draw = createChannel(settings);
		const adjusted = createChannel({ ...settings, values: [0.5] });
		const args = { input, seconds: 0 };
		expect(sample({ frame: draw(args) })).toEqual([
			125, 106, 172, 139, 126, 123, 172, 121, 78,
		]);
		expect(sample({ frame: adjusted(args) })).toEqual([
			84, 105, 144, 136, 160, 62, 129, 159, 101,
		]);
		expect(createChannel({ ...settings, values: [0] })(args)).toEqual(input);
	});
	it("handles a single texel and clamps partially transparent blur colors", () => {
		const single = createChannel({ kind: "soft-blur", width: 1, height: 1 });
		expect(
			single({ input: Uint8Array.of(200, 100, 50, 100), seconds: 0 })
		).toEqual(Uint8Array.of(100, 100, 50, 100));
	});
	it("preserves frame ownership when reusing the two blur passes", () => {
		const draw = createChannel({ kind: "soft-blur", width, height });
		const frame = draw({ input, seconds: 0 });
		const saved = frame.slice();
		const blank = new Uint8Array(input.length);
		expect(draw({ input: blank, seconds: 1 })).toEqual(blank);
		expect(frame).toEqual(saved);
		expect(draw({ input, seconds: 0 })).toEqual(saved);
	});
	it("applies the fourth distortion slider independently of the exposure", () => {
		const settings = { kind: "turbulent-flash", width, height } as const;
		const args = { input, seconds: 0.12 };
		const draw = createChannel({
			...settings,
			values: [0.72, 0.23, 0.81, 0.34],
		});
		const adjusted = createChannel({
			...settings,
			values: [0.72, 0.23, 0.81, 0.65],
		});
		expect(sample({ frame: draw(args) })).toEqual([
			1, 26, 52, 1, 107, 7, 141, 114, 71,
		]);
		expect(sample({ frame: adjusted(args) })).toEqual([
			1, 26, 52, 2, 107, 6, 141, 113, 71,
		]);
		expect(createChannel({ ...settings, values: [0, 0, 0, 0] })(args)).toEqual(
			input
		);
	});
	it("seeks using the exposure clock without advancing any prior frame", () => {
		const draw = createChannel({ kind: "turbulent-flash", width, height });
		const first = draw({ input, seconds: 0.12 });
		expect(sample({ frame: first })).toEqual([
			2, 37, 71, 2, 147, 11, 190, 156, 96,
		]);
		expect(draw({ input, seconds: 2.113 })).not.toEqual(first);
		expect(draw({ input, seconds: 0.12 })).toEqual(first);
	});
});
