// @vitest-environment node
import { describe, it, expect } from "vitest";
import { LUMI_FACE_PROFILES } from "../qcut-independent-effect/lumi-face-presets.js";
import { faceSpriteIndices } from "../qcut-independent-effect/lumi-face-motion.js";
import { projectFaceProps } from "../qcut-independent-effect/face-prop-transform.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function lookup({ name }: { name: string }) {
	const profile = LUMI_FACE_PROFILES.find((item) => item.name === name);
	if (!profile) throw new Error("Missing face preset");
	return profile;
}
function project({ name, values = [] }: { name: string; values?: number[] }) {
	return projectFaceProps({
		width: 1080,
		height: 1920,
		profile: lookup({ name }),
		values,
		camera: {
			axes: [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
			],
			origin: [0, 0, -20],
		},
	});
}
describe("Lumi face capture", () => {
	it.each(
		LUMI_FACE_PROFILES
	)("keeps $name projections finite at the authored limits", (profile) => {
		const { name, sprites, streams } = profile;
		const controls = effectControls({ profile });
		expect(new Set(controls.map((control) => control.key)).size).toBe(
			controls.length
		);
		expect(sprites.length).toBeGreaterThan(0);
		expect(sprites.length).toBeLessThanOrEqual(4);
		expect(new Set(sprites.map((s) => s.source))).toEqual(
			new Set(streams.map((_, index) => index))
		);
		for (const key of ["defaultValue", "minimum", "maximum"] as const) {
			const planes = project({
				name,
				values: controls.map((control) => control[key]),
			});
			if (key === "defaultValue") expect(planes).toEqual(project({ name }));
			expect(planes).toHaveLength(sprites.length);
			for (const plane of planes) {
				expect(plane.rows).toHaveLength(9);
				expect(plane.rows.every(Number.isFinite)).toBe(true);
			}
		}
	});
	it("retains the neutral mask capture offset and preserves horizontal and vertical controls", () => {
		const name = "川剧脸谱";
		const [neutral] = project({ name });
		expect(neutral.rows[2]).toBeCloseTo(-1 / (45 * 3 * 19), 9);
		expect(neutral.rows[5]).toBe(0);
		const [moved] = project({ name, values: [0.5, 1, 1] });
		expect(moved.rows[2]).toBeLessThan(0);
		expect(moved.rows[5]).toBeGreaterThan(0);
		expect(project({ name, values: [0] })[0].rows).toEqual(Array(9).fill(0));
		expect(project({ name: "圣诞帽", values: [0.5, 0] })[0].opacity).toBe(0);
	});
	it("uses nearest frames and the authored speed and loop endpoints", () => {
		const indices = ({ name, speed }: { name: string; speed?: number }) =>
			Array.from(
				{ length: 8 },
				(_, i) =>
					faceSpriteIndices({
						profile: lookup({ name }),
						seconds: i / 4,
						speed,
					})[0]
			);
		expect(indices({ name: "喵喵框" })).toEqual([0, 8, 15, 22, 30, 38, 45, 52]);
		expect(indices({ name: "喵喵框", speed: 1 })).toEqual([
			0, 15, 30, 45, 60, 75, 1, 16,
		]);
		expect(indices({ name: "一脸问号" })).toEqual([0, 3, 6, 8, 11, 14, 17, 20]);
		expect(indices({ name: "一脸问号", speed: 0 })).toEqual([
			0, 1, 2, 3, 4, 5, 6, 7,
		]);
		expect(indices({ name: "圣诞帽" })).toEqual(Array(8).fill(0));
	});
	it("rejects invalid frame requests", () => {
		const profile = lookup({ name: "双马尾" });
		for (const seconds of [-1, NaN, Infinity, Number.MAX_VALUE]) {
			expect(() => faceSpriteIndices({ profile, seconds })).toThrow();
		}
		expect(() =>
			faceSpriteIndices({ profile, seconds: 1, speed: 1.1 })
		).toThrow();
	});
});
