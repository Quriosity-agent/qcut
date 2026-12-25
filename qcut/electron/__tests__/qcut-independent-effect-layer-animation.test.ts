// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerAnimation } from "../qcut-independent-effect/layer-animation.js";

function makeTracks({ rows }: { rows: string }) {
	const animation = Buffer.from(
		"local ae_keyframes = { ['node#position#vector']={" + rows + "} }"
	);
	return layerAnimation({ animation });
}
const first = "{{.33,0,.67,1},{0,1},{{-2,9},{8,12}},{1}}";

describe("composition track binding", () => {
	it("keeps coordinates independent and evaluates arbitrary seeks without carrying the previous key", () => {
		const channel = makeTracks({
			rows: first + ",{{.33,0,.67,1},{1,2},{{8,12},{5,4}}}",
		});
		const name = "node#position#vector";
		const x = channel({ name }),
			y = channel({ name, axis: 1 });
		expect(x({ time: 3 })).toBe(5);
		expect(y({ time: -1 })).toBe(9);
		expect(y({ time: 1.5 })).toBeCloseTo(8, 1);
		expect(x({ time: 0.5 })).toBeCloseTo(3, 1);
		expect(y({ time: 1 })).toBeCloseTo(12, 4);
		expect(y({ time: 1.5 })).toBeCloseTo(8, 1);
		expect(() => channel({ name, axis: 2 })).toThrow();
		expect(() => channel({ name: "other" })).toThrow();
	});
	it("samples spatial curves by arc length, including motion on a constant endpoint axis", () => {
		const name = "node#position#vector";
		const channel = makeTracks({
			rows: "{{0,0,1,1},{0,1},{{0,0},{20,0},{0,20},{20,20}},{6415},{0}}",
		});
		const x = channel({ name }),
			y = channel({ name, axis: 1 });
		expect(y({ time: 0.5 })).toBeCloseTo(15, 2);
		expect(x({ time: 0.5 })).toBeCloseTo(10, 1);
		expect(y({ time: 0.25 })).toBeCloseTo(9.67, 1);
		expect(y({ time: 1 })).toBe(0);
		const z = makeTracks({
			rows: "{{0,0,1,1},{0,1},{{0,0,0},{0,0,80},{0,0,0},{0,0,0}},{6413},{0}}",
		})({ name, axis: 2 });
		expect(z({ time: 0.5 })).toBeCloseTo(40, 0);
	});
	it("preserves the flash camera offset on a stationary spatial segment", () => {
		const name = "node#position#vector";
		const channel = makeTracks({
			rows: "{{.33,.33,0,0},{0,1.166667},{{540,960,0},{540,960,0},{540,960,0},{540,960,0}},{6413},{0}}",
		});
		const x = channel({ name });
		const y = channel({ name, axis: 1 });
		const beforeCut = { time: 1.083333 };
		expect(x(beforeCut)).toBe(539.984375);
		expect(y(beforeCut)).toBe(959.953125);
		expect(x({ time: 1.166667 })).toBe(540);
		expect(y({ time: 1.166667 })).toBe(960);
	});
	it("holds a key until the cut and preserves relative scalar excursions", () => {
		const name = "node#position#vector";
		const sample = makeTracks({
			rows: "{{0,0,1,1},{0,1},{{20},{30}},{6417},{2}},{{0,4,1,4},{1,2},{{30},{30}},{6417},{0}}",
		})({ name });
		expect(sample({ time: 0.999 })).toBe(20);
		expect(sample({ time: 1.5 })).toBeCloseTo(33, 3);
		expect(sample({ time: 2 })).toBe(30);
	});
	it("selects the axis-specific easing handles for scale", () => {
		const name = "node#position#vector";
		const channel = makeTracks({
			rows: "{{0,0,0,0,1,0,1,1,1,0,1,1},{0,1},{{0,0,0},{1,1,1}},{6414},{0}}",
		});
		expect(channel({ name })({ time: 0.5 })).toBeCloseTo(0.125, 2);
		expect(channel({ name, axis: 1 })({ time: 0.5 })).toBeCloseTo(0.875, 2);
	});
	it.each([
		"{{0,0,1,1},{0,1},{{0,0},{1,1}},{6415},{0}}",
		"{{0,0,1,1},{0,1},{{0,0,0},{1,1,2},{1,1},{2,2,2}},{6413},{0}}",
		first + "," + first,
		"{{0,0,1},{0,1},{{1},{2}}}",
		"{{0,0,1,1},{2,2},{{1},{2}}}",
		"{{0,0,1,1},{2,3},{{},{2}}}",
		"{{0,0,1,1},{2,3},{{1},doWork()}}",
		"",
	])("rejects empty, malformed and overlapping segments %s", (rows) => {
		expect(() =>
			makeTracks({ rows })({ name: "node#position#vector" })
		).toThrow();
	});
	it("requires the pinned animation data", () => {
		expect(() => layerAnimation({})).toThrow();
	});
});
