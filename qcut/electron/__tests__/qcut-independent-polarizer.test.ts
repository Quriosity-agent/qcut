// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	encodeIndependentGraph,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_GRAPH_PROFILES.find(
	({ kind }) => kind === "polarizer"
);
if (!profile) throw new Error("Missing polarizer filter profile.");
function constantCube({ value }: { value: number }) {
	return { size: 64, values: new Float32Array(64 ** 3 * 3).fill(value) };
}
const highlight = constantCube({ value: 0 });
const subject = constantCube({ value: 1 });
const graph = {
	profile,
	cube: constantCube({ value: 0.25 }),
	polarizerCubes: [highlight, subject],
};

describe("polarizer", () => {
	it("pins the measured model declarations and package version", () => {
		const card = {
			resourceId: "7551730483399314751",
			version: "0dc90e97114f4e8c7a0a86604739bc6c",
			title: "偏振镜",
			implementation: "shader" as const,
			categories: [],
			cacheStatus: "cached" as const,
			available: true,
			verification: "unverified" as const,
			lutCount: 0,
			requirements: ["blit", "matting", "sky_seg"],
		};
		expect(supportsIndependentGraph({ card })).toBe(true);
		expect(
			supportsIndependentGraph({
				card: { ...card, version: "00000000000000000000000000000000" },
			})
		).toBe(false);
		expect(
			supportsIndependentGraph({ card: { ...card, requirements: ["face"] } })
		).toBe(false);
	});
	it("serializes the grade, highlights and subject in order", () => {
		const data = encodeIndependentGraph({ graph });
		const bytes = 64 ** 3 * 16;
		expect(data.readUInt32LE(0)).toBe(18);
		expect(data.length).toBe(24 + bytes * 3);
		expect([0, 1, 2].map((i) => data.readFloatLE(24 + i * bytes))).toEqual([
			0.25, 0, 1,
		]);
	});
	it("rejects malformed or missing auxiliary LUTs", () => {
		for (const polarizerCubes of [
			undefined,
			[highlight],
			[subject, subject, highlight],
			[{ size: 2, values: new Float32Array(24) }, subject],
		]) {
			expect(() =>
				encodeIndependentGraph({ graph: { ...graph, polarizerCubes } })
			).toThrow(/polarizer/);
		}
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, profile: { ...profile, alphaWeighted: true } },
			})
		).toThrow(/polarizer/);
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"grades highlights and an upright portrait matte separately across bypass",
		async () => {
			const width = 32,
				height = 32;
			const renderMask = vi.fn(async () => ({
				width,
				height,
				bytes: Uint8Array.from({ length: width * height }, (_, i) =>
					i < (width * height) / 2 ? 255 : 0
				),
				orientation: "top-left" as const,
			}));
			const dispose = vi.fn(async () => {});
			const session = await createIndependentFilterSession({
				identity: profile,
				graph,
				maskSource: { render: renderMask, dispose },
			});
			const rgba = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : Math.floor(i / 4) % width < width / 2 ? 100 : 240
			);
			const frame = { ...profile, width, height, rgba, timestampSeconds: 0 };
			try {
				const idle = await session.render({ ...frame, intensity: 0 });
				expect(idle.rgba).toEqual(rgba);
				expect(renderMask).not.toHaveBeenCalled();
				const result = await session.render({ ...frame, intensity: 100 });
				expect(renderMask).toHaveBeenCalledOnce();
				expect(result.maskProvider).toBeUndefined();
				expect(result.rgba[0]).toBe(255);
				expect(result.rgba[width * (height - 1) * 4]).toBe(64);
				expect(result.rgba.at(-4)).toBe(120);
				expect(result.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(
					true
				);
			} finally {
				await session.dispose();
			}
			expect(dispose).toHaveBeenCalledOnce();
		},
		120_000
	);
});
