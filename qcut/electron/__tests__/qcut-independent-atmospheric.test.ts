// @vitest-environment node
import { describe, expect, it } from "vitest";
import { encodeIndependentGraph } from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_INVARIANT_PROFILES } from "../qcut-independent-filter/graph-profiles-invariant.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_INVARIANT_PROFILES.find(
	(entry) => entry.kind === "atmospheric-blur"
);
if (!profile) throw new Error("Missing atmospheric filter profile.");
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(1) };
const overlay = {
	width: 512,
	height: 512,
	rgba: new Uint8Array(512 * 512 * 4),
};
const graph = { profile, cube, overlay };

describe("atmospheric blur", () => {
	it("requires both measured 64-level atlases and an equal skin table", () => {
		expect(encodeIndependentGraph({ graph }).readUInt32LE(0)).toBe(20);
		for (const invalid of [
			{ profile, cube },
			{ ...graph, profile: { ...profile, maskInvariant: "vf" as const } },
			{ ...graph, profile: { ...profile, alphaWeighted: true } },
			{ ...graph, overlay: { ...overlay, height: 511 } },
			{ ...graph, cube: { size: 2, values: new Float32Array(24) } },
		])
			expect(() => encodeIndependentGraph({ graph: invalid })).toThrow(
				/atmospheric/
			);
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"preserves zero intensity and uses the finishing grade without any mask",
		async () => {
			const session = await createIndependentFilterSession({
				identity: profile,
				graph,
			});
			const rgba = Uint8Array.from({ length: 48 * 32 * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : 67
			);
			const render = ({ intensity }: { intensity: number }) =>
				session.render({
					...profile,
					width: 48,
					height: 32,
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
				expect(full.rgba.every((v) => v === 255)).toBe(true);
				expect(partial.rgba[0]).toBeGreaterThan(67);
				expect(partial.rgba[0]).toBeLessThan(255);
			} finally {
				await session.dispose();
			}
		},
		120000
	);
});
