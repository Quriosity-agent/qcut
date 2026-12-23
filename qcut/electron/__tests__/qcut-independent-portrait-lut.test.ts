// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import {
	encodeIndependentGraph,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_GRAPH_PROFILES.find(
	({ kind }) => kind === "portrait-dual-lut"
)!;
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3) };
const skinCube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(1) };
const graph = { profile, cube, skinCube };

describe("portrait LUT pair", () => {
	it("selects the exact person-matting package without skin segmentation", () => {
		const card = {
			resourceId: "7462636960557927699",
			version: "92e7bc7ca6f8381bdf25c4540669f28b",
			title: "粉蓝烟花",
			implementation: "shader" as const,
			categories: [],
			cacheStatus: "cached" as const,
			available: true,
			verification: "unverified" as const,
			requirements: ["blit", "matting"],
			lutCount: 0,
		};
		expect(supportsIndependentGraph({ card })).toBe(true);
		expect(
			supportsIndependentGraph({ card: { ...card, version: "other" } })
		).toBe(false);
		expect(
			supportsIndependentGraph({
				card: { ...card, requirements: ["skin_seg"] },
			})
		).toBe(false);
		expect(profile.dualLut).toBeUndefined();
	});
	it("reuses the dual atlas compositor and requires two 64-level LUTs", () => {
		const data = encodeIndependentGraph({ graph });
		expect(data.readUInt32LE(0)).toBe(11);
		const offset = 24 + 64 ** 3 * 16;
		expect(data.readUInt32LE(offset + 8)).toBe(1);
		expect(data.readUInt32LE(offset + 20)).toBe(64);
		expect(() => encodeIndependentGraph({ graph: { profile, cube } })).toThrow(
			/portrait/
		);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, profile: { ...profile, alphaWeighted: true } },
			})
		).toThrow(/portrait/);
		expect(() =>
			encodeIndependentGraph({
				graph: {
					...graph,
					skinCube: { size: 2, values: new Float32Array(24) },
				},
			})
		).toThrow(/portrait/);
	});
	it("refuses a skin model for a person matte", async () => {
		await expect(
			createIndependentFilterSession({
				identity: profile,
				graph,
				maskProvider: "qcut-coreml-skin-v1",
			})
		).rejects.toThrow(/portrait/i);
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"keeps top-down orientation, alpha, bypass and provider identity",
		async () => {
			const render = vi.fn(async () => ({
				width: 1,
				height: 2,
				orientation: "top-left" as const,
				bytes: new Uint8Array([255, 0]),
			}));
			const dispose = vi.fn(async () => {});
			const s = await createIndependentFilterSession({
				identity: profile,
				graph,
				maskSource: { render, dispose },
			});
			const width = 32,
				height = 16;
			const rgba = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
				i % 4 === 3 ? 191 : 96
			);
			const input = { ...profile, width, height, rgba, timestampSeconds: 0 };
			try {
				const [full, off, half] = await Promise.all([
					s.render({ ...input, intensity: 100 }),
					s.render({ ...input, intensity: 0 }),
					s.render({ ...input, intensity: 50 }),
				]);
				expect(off.rgba).toEqual(rgba);
				expect(render).toHaveBeenCalledTimes(2);
				expect(full.maskProvider).toBeUndefined();
				expect([...full.rgba.slice(0, 4)]).toEqual([255, 255, 255, 191]);
				expect([...full.rgba.slice(-4)]).toEqual([0, 0, 0, 191]);
				expect(half.rgba.at(-4)).toBe(48);
			} finally {
				await s.dispose();
			}
			expect(dispose).toHaveBeenCalledTimes(1);
		},
		120000
	);
});
