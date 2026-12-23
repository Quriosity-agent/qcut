// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	encodeIndependentGraph,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_GRAPH_PROFILES.find(
	(entry) => entry.kind === "vinyl-grain"
)!;
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(0.5) };

describe("vinyl grain", () => {
	it("accepts only the tested package and its 64-level atlas", () => {
		const card = {
			resourceId: "7221805176410180921",
			version: "dcaf5f83bfd57d864799e1c6b2bef4df",
			title: "黑胶唱片",
			implementation: "shader" as const,
			categories: [],
			cacheStatus: "cached" as const,
			available: true,
			verification: "unverified" as const,
			lutCount: 0,
		};
		expect(supportsIndependentGraph({ card })).toBe(true);
		expect(
			supportsIndependentGraph({ card: { ...card, version: "unseen" } })
		).toBe(false);
		expect(
			encodeIndependentGraph({ graph: { profile, cube } }).readUInt32LE(0)
		).toBe(16);
		expect(() =>
			encodeIndependentGraph({
				graph: { profile, cube: { size: 2, values: new Float32Array(24) } },
			})
		).toThrow(/vinyl/);
		expect(() =>
			encodeIndependentGraph({
				graph: { profile: { ...profile, alphaWeighted: true }, cube },
			})
		).toThrow(/vinyl/);
	});

	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"replays the same phase after seeks and zero-strength frames",
		async () => {
			const session = await createIndependentFilterSession({
				graph: { profile, cube },
				identity: profile,
			});
			const width = 32;
			const height = 24;
			const rgba = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : 128
			);
			const render = ({
				timestampSeconds,
				intensity = 100,
			}: {
				timestampSeconds: number;
				intensity?: number;
			}) =>
				session.render({
					...profile,
					width,
					height,
					rgba,
					intensity,
					timestampSeconds,
				});
			try {
				const [first, zero, later, repeat, rounded] = await Promise.all([
					render({ timestampSeconds: 1 / 30 }),
					render({ timestampSeconds: 1, intensity: 0 }),
					render({ timestampSeconds: 2 }),
					render({ timestampSeconds: 1 / 30 }),
					render({ timestampSeconds: 0.033333 }),
				]);
				expect(zero.rgba).toEqual(rgba);
				expect(first.rgba).not.toEqual(later.rgba);
				expect(repeat.rgba).toEqual(first.rgba);
				expect(rounded.rgba).toEqual(first.rgba);
				expect(first.maskProvider).toBeUndefined();
				const red = first.rgba.filter((_, i) => i % 4 === 0);
				expect(Math.min(...red)).toBeLessThan(125);
				expect(Math.max(...red)).toBeGreaterThan(139);
				expect(first.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
			} finally {
				await session.dispose();
			}
		},
		120_000
	);
});
