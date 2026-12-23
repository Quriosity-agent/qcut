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
	it.each([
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
