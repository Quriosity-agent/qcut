// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	encodeIndependentGraph,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

function paradiseProfile() {
	const profile = INDEPENDENT_GRAPH_PROFILES.find(
		(entry) => entry.kind === "paradise-film"
	);
	if (!profile) throw new Error("Missing paradise film graph profile");
	return profile;
}

const profile = paradiseProfile();
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(0.5) };
const paradiseImages = [
	new Uint8Array(360 * 360 * 4),
	new Uint8Array(300 * 300 * 4).fill(128),
	new Uint8Array(512 * 512 * 4).fill(255),
];
const graph = { profile, cube, paradiseImages };

const metalTest = it.skipIf(
	process.platform !== "darwin" ||
		process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
);

function spatialGraph() {
	const values = new Float32Array(64 ** 3 * 3);
	const atlas = new Uint8Array(512 * 512 * 4);
	for (let blue = 0; blue < 64; blue++) {
		for (let green = 0; green < 64; green++) {
			for (let red = 0; red < 64; red++) {
				const index = ((blue * 64 + green) * 64 + red) * 3;
				values[index] = red / 63;
				values[index + 1] = green / 63;
				values[index + 2] = blue / 63;
				const x = (blue % 8) * 64 + red;
				const y = Math.floor(blue / 8) * 64 + green;
				const offset = (y * 512 + x) * 4;
				// Swapping red and blue distinguishes the finished image from an intermediate pass.
				atlas[offset] = Math.round((blue * 255) / 63);
				atlas[offset + 1] = Math.round((green * 255) / 63);
				atlas[offset + 2] = Math.round((red * 255) / 63);
				atlas[offset + 3] = 255;
			}
		}
	}
	return {
		profile,
		cube: { size: 64, values },
		paradiseImages: [paradiseImages[0], paradiseImages[1], atlas],
	};
}

function spatialFrame({ width, height }: { width: number; height: number }) {
	const colors = [
		[226, 45, 31, 255],
		[4, 255, 8, 255],
		[41, 31, 228, 255],
		[248, 200, 36, 255],
	];
	const rgba = new Uint8Array(width * height * 4);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const index = Number(x >= width / 2) + 2 * Number(y >= height / 2);
			rgba.set(colors[index], (y * width + x) * 4);
		}
	}
	return rgba;
}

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
	metalTest(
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
	metalTest(
		"keeps spatial orientation and saturated green through wide, tall and wide renders",
		async () => {
			const session = await createIndependentFilterSession({
				graph: spatialGraph(),
				identity: profile,
			});
			const render = async ({
				width,
				height,
			}: {
				width: number;
				height: number;
			}) => {
				const { rgba } = await session.render({
					...profile,
					width,
					height,
					rgba: spatialFrame({ width, height }),
					intensity: 100,
					timestampSeconds: 0,
				});
				const pixels = [0, 1, 2, 3].map((index) => {
					const x = index % 2 === 0 ? width / 4 : (width * 3) / 4;
					const y = index < 2 ? height / 4 : (height * 3) / 4;
					const offset = (y * width + x) * 4;
					return Array.from(rgba.subarray(offset, offset + 4));
				});

				return { rgba, pixels };
			};
			try {
				const wide = { width: 48, height: 32 };
				const [first, portrait, again] = await Promise.all([
					render(wide),
					render({ width: 32, height: 48 }),
					render(wide),
				]);
				for (const { pixels } of [first, portrait, again]) {
					// Near-saturated green drives the red and blue frost bases below zero.
					expect(pixels[1]).toEqual([0, 255, 0, 255]);
					expect(pixels[0][2]).toBeGreaterThan(250);
					expect(pixels[0][1]).toBeLessThan(60);
					expect(pixels[2][0]).toBeGreaterThan(250);
					expect(pixels[2][2]).toBeLessThan(12);
					expect(pixels[3][1]).toBeGreaterThan(200);
					expect(pixels[3][2]).toBeGreaterThan(250);
				}
				expect(portrait.rgba).not.toEqual(first.rgba);
				expect(again.rgba).toEqual(first.rgba);
			} finally {
				await session.dispose();
			}
		},
		120000
	);
});
