// @vitest-environment node
import { describe, expect, it } from "vitest";
import { encodeIndependentGraph } from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_INVARIANT_PROFILES } from "../qcut-independent-filter/graph-profiles-invariant.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_INVARIANT_PROFILES.find(
	(entry) => entry.kind === "vintage-detail"
)!;
const slice = 64 * 64 * 3;
const cube = {
	size: 64,
	values: new Float32Array(64 * slice).fill(1, slice, 2 * slice),
};
const graph = { profile, cube };

describe("vintage detail", () => {
	it("accepts only the measured tiled mask-invariant grade", () => {
		expect(encodeIndependentGraph({ graph }).readUInt32LE(0)).toBe(21);
		for (const invalid of [
			{ profile: { ...profile, maskInvariant: "vf" as const }, cube },
			{ profile: { ...profile, alphaWeighted: true }, cube },
			{ profile, cube: { size: 2, values: new Float32Array(24) } },
		])
			expect(() => encodeIndependentGraph({ graph: invalid })).toThrow(
				/vintage/
			);
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"floors the blue slice and preserves top and bottom after all surface changes",
		async () => {
			const session = await createIndependentFilterSession({
				identity: profile,
				graph,
			});
			const width = 48,
				height = 32;
			const rgba = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : i < width * height * 2 ? 7 : 11
			);
			const render = ({ intensity }: { intensity: number }) =>
				session.render({
					...profile,
					width,
					height,
					rgba,
					timestampSeconds: 0,
					intensity,
				});
			try {
				const [zero, full, partial] = await Promise.all([
					render({ intensity: 0 }),
					render({ intensity: 100 }),
					render({ intensity: 50 }),
				]);
				expect(zero.rgba).toEqual(rgba);
				expect(full.maskProvider).toBeUndefined();
				expect(full.rgba[0]).toBe(255);
				expect(full.rgba.at(-4)).toBe(0);
				expect(full.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
				expect(partial.rgba[0]).toBeGreaterThan(7);
				expect(partial.rgba[0]).toBeLessThan(255);
			} finally {
				await session.dispose();
			}
		},
		120000
	);
});
