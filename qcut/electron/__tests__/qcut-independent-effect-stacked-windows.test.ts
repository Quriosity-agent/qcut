// @vitest-environment node
import { describe, expect, it } from "vitest";
import { windowTracks } from "../qcut-independent-effect/layer-stacked-windows.js";

function clip({ omit = "" }: { omit?: string } = {}) {
	const properties = [
		"482-scale",
		"483-scale",
		"484-scale",
		"485-scale",
		"484-offsetGlobalX",
		"484-offsetGlobalY",
	];
	const rows = properties
		.filter((name) => name !== omit)
		.map((name, index) => {
			const [id, prop] = name.split("-");
			return `['LumiAnimSeqLayout_${id}-effect0#${prop}#number']={{{0,0,1,1},{0,1},{{0},{${index + 1}}},{6417},{0}}}`;
		});
	return Buffer.from(`local ae_keyframes={${rows.join(",")}}`);
}
describe("stacked window coverage", () => {
	it("keeps all four scale tracks separate from the moving pane offsets", () => {
		const read = windowTracks({ animation: clip() });
		expect(read({ time: 1 })).toEqual([1, 2, 3, 4, 5, 6]);
		expect(read({ time: -1 })).toEqual([0, 0, 0, 0, 0, 0]);
		const mid = read({ time: 0.5 });
		for (const [index, value] of mid.entries())
			expect(value).toBeCloseTo((index + 1) * 0.5, 2);
		expect(read({ time: 1 })).toEqual([1, 2, 3, 4, 5, 6]);
	});
	it("refuses an incomplete matte animation", () => {
		expect(() => windowTracks({})).toThrow();
		expect(() =>
			windowTracks({ animation: clip({ omit: "483-scale" }) })
		).toThrow();
		expect(() =>
			windowTracks({ animation: clip({ omit: "484-offsetGlobalY" }) })
		).toThrow();
	});
});
