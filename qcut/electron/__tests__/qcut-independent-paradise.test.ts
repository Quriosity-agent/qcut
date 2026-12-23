// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	encodeIndependentGraph,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = INDEPENDENT_GRAPH_PROFILES.find(
	(entry) => entry.kind === "paradise-film"
)!;
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(0.5) };
const paradiseImages = [
	new Uint8Array(360 * 360 * 4),
	new Uint8Array(300 * 300 * 4).fill(128),
	new Uint8Array(512 * 512 * 4).fill(255),
];
const graph = { profile, cube, paradiseImages };

describe("paradise film", () => {
	it("recognizes the measured blit-only package", () => {
		const card = {
			resourceId: "7239977329668263227",
			version: "5fe0f2ffeb0cb09293384775d03d06d4",
			title: "旧乐园",
			implementation: "shader" as const,
			categories: [],
			cacheStatus: "cached" as const,
			available: true,
			verification: "unverified" as const,
			lutCount: 0,
		};
		expect(
			supportsIndependentGraph({ card: { ...card, requirements: ["blit"] } })
		).toBe(true);
		expect(
			supportsIndependentGraph({ card: { ...card, requirements: ["face"] } })
		).toBe(false);
		expect(
			supportsIndependentGraph({ card: { ...card, version: "other" } })
		).toBe(false);
	});
	it("orders the frost, noise and finishing atlas payloads", () => {
		const data = encodeIndependentGraph({ graph });
		expect(data.readUInt32LE(0)).toBe(17);
		let offset = 24 + 64 ** 3 * 16;
		for (const image of paradiseImages) {
			expect(data.subarray(offset, offset + image.length).equals(image)).toBe(
				true
			);
			offset += image.length;
		}
		expect(data.length).toBe(offset);
	});
	it("rejects missing, reordered or incompatible textures", () => {
		expect(() => encodeIndependentGraph({ graph: { profile, cube } })).toThrow(
			/paradise/
		);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, paradiseImages: [...paradiseImages].reverse() },
			})
		).toThrow(/paradise/);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, cube: { size: 2, values: new Float32Array(24) } },
			})
		).toThrow(/paradise/);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, profile: { ...profile, alphaWeighted: true } },
			})
		).toThrow(/paradise/);
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"retains the final atlas across aspect changes and zero-strength bypass",
		async () => {
			const session = await createIndependentFilterSession({
				graph,
				identity: profile,
			});
			const rgba = Uint8Array.from({ length: 32 * 24 * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : 96
			);
			const render = ({
				width,
				height,
				intensity,
			}: {
				width: number;
				height: number;
				intensity: number;
			}) =>
				session.render({
					...profile,
					width,
					height,
					rgba,
					intensity,
					timestampSeconds: 0,
				});
			try {
				const [wide, bypass, tall, again] = await Promise.all([
					render({ width: 32, height: 24, intensity: 100 }),
					render({ width: 24, height: 32, intensity: 0 }),
					render({ width: 24, height: 32, intensity: 100 }),
					render({ width: 32, height: 24, intensity: 100 }),
				]);
				expect(bypass.rgba).toEqual(rgba);
				expect(wide.rgba.every((v) => v === 255)).toBe(true);
				expect(tall.rgba).toEqual(wide.rgba);
				expect(again.rgba).toEqual(wide.rgba);
			} finally {
				await session.dispose();
			}
		},
		120000
	);
});
