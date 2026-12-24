// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	playerControls,
	playerGraph,
	playerLayout,
} from "../qcut-independent-effect/seek-player.js";

function plan({ values = [] }: { values?: number[] } = {}) {
	const track = "{{{0,0,1,1},{0,150},{{560,890},{668,1082}}}}";
	const animation = Buffer.from(
		'local ae_attribute={["ADBE_Position_0_0"]=' +
			track +
			',["ADBE_Position_1_1"]=' +
			track +
			"}"
	);
	const bytes = Buffer.from("void main(){}");
	const data = {
		animation,
		fragment: bytes,
		stages: Array<typeof bytes>(7).fill(bytes),
		textures: Array<typeof bytes>(4).fill(bytes),
		kernel: undefined,
		kernelVertex: undefined,
	};
	return { width: 1920, height: 1080, values, data };
}
describe("spectrum player", () => {
	it.each([
		[9, 19, 0.67, 0.37, 1],
		[9, 16, 0.63, 0.37, 1],
		[3, 4, 0.6, 0.27, 1],
		[1, 1, 0.52, 0.14, 0.8],
		[4, 3, 0.52, 0.14, 0.8],
		[16, 9, 0.52, 0.15, 0.8],
		[19, 9, 0.5, 0.15, 0.8],
	])("selects the %i x %i artwork anchors", (width, height, y, title, scale) => {
		const layout = playerLayout({ width, height });
		expect(layout.y).toBe(y);
		expect(layout.icons.u_highPos).toEqual([0.5, title, scale]);
		expect(layout.icons.u_circlePos[1]).toBe(width === height ? 0.9 : 0.87);
	});
	it("uses the wider layout at an exact midpoint", () => {
		expect(playerLayout({ width: 7, height: 8 }).ratio).toBe(1);
		expect(playerLayout({ width: 699, height: 800 }).ratio).toBe(0.75);
		expect(() => playerLayout({ width: 0, height: 720 })).toThrow(RangeError);
	});
	it("distinguishes untouched controls from explicit values on both sides of neutral", () => {
		expect(playerControls({ values: [] })).toMatchObject({
			blur: 30,
			range: 1,
			size: 1,
			brightness: -0.2,
		});
		const adjusted = playerControls({ values: [0, 0, 0, 1, 0, 1] });
		expect(adjusted).toMatchObject({
			blur: 0,
			range: 0,
			size: 0.5,
			shift: { u_horizontalShift: -1, u_verticalShift: 1 },
		});
		expect(adjusted.brightness).toBeCloseTo(0.09);
		expect(playerControls({ values: [1, 1, 1, 0.4] }).brightness).toBe(0);
		expect(() => playerControls({ values: [Number.NaN] })).toThrow(RangeError);
	});
	it("seeks the cover and the trace together while keeping the two blurs independent", () => {
		const full = playerGraph(plan());
		const noBlur = playerGraph(plan({ values: [0] }));
		expect(full.passes.length - noBlur.passes.length).toBe(4);
		const draw = ({ time }: { time: number }) =>
			full.timing({ time, seconds: time, duration: 5 });
		const middle = draw({ time: 2.5 });
		const start = draw({ time: 0 });
		expect(middle.readFloatLE(32) - start.readFloatLE(32)).toBeCloseTo(0.05, 3);
		expect(middle.readFloatLE(40) - start.readFloatLE(40)).toBeCloseTo(
			0.036,
			3
		);
		expect(draw({ time: 2.5 })).toEqual(middle);
		const last = draw({ time: 5 });
		expect(last.readFloatLE(40)).toBe(
			Math.fround(Math.fround(0.503) + Math.fround(128 / 1080) * 0.72)
		);
		expect(
			noBlur.passes.find((p) => p.inputs.blurBackgroundTex === 0)
		).toBeDefined();
	});
	it("rejects absent artwork and malformed tracks", () => {
		const input = plan();
		const data = { ...input.data, textures: [] };
		expect(() => playerGraph({ ...input, data })).toThrow(/material/);
		expect(() =>
			playerGraph({
				...input,
				data: { ...input.data, animation: Buffer.from("bad") },
			})
		).toThrow();
	});
});
