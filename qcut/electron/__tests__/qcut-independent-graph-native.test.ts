// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";
import { parseAdobeThreeDl } from "../qcut-independent-filter/adobe-three-dl.js";
import type { IndependentGraphData } from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";

const cube = parseAdobeThreeDl({
	text: [
		"0 1023",
		...Array.from({ length: 8 }, (_, i) =>
			[i >> 2, (i >> 1) & 1, i & 1].map((n) => n * 4095).join(" ")
		),
	].join("\n"),
});
const base = INDEPENDENT_GRAPH_PROFILES[0];

describe.skipIf(
	process.platform !== "darwin" ||
		process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
)("real independent graph Metal", () => {
	it("center-crops Club paper on both axes and scales the blend with intensity", async () => {
		const profile = INDEPENDENT_GRAPH_PROFILES.find(
			(p) => p.kind === "paper-soft-light"
		)!;
		const paper = new Uint8Array(800 * 800 * 4).fill(255);
		for (let y = 0; y < 800; y++) {
			for (let x = 0; x < 800; x++) {
				const offset = (y * 800 + x) * 4;
				paper[offset] = x < 200 ? 0 : 255;
				paper[offset + 1] = y < 200 ? 0 : 255;
			}
		}
		const session = await createIndependentFilterSession({
			identity: profile,
			graph: {
				profile,
				cube: { size: 64, values: new Float32Array(64 ** 3 * 3).fill(0.25) },
				overlay: { width: 800, height: 800, rgba: paper },
			},
		});
		const rgba = new Uint8Array(16).fill(255);
		const render = async ({
			width,
			intensity,
		}: {
			width: number;
			intensity: number;
		}) =>
			session.render({ ...profile, width, height: 4 / width, rgba, intensity });
		try {
			const wide = await render({ width: 4, intensity: 100 });
			expect(wide.maskProvider).toBeUndefined();
			expect(Array.from(wide.rgba.slice(0, 4))).toEqual([45, 89, 89, 255]);
			expect(Array.from(wide.rgba.slice(-4))).toEqual([89, 89, 89, 255]);
			const tall = await render({ width: 1, intensity: 100 });
			expect(Array.from(tall.rgba.slice(0, 4))).toEqual([89, 89, 89, 255]);
			expect(Array.from(tall.rgba.slice(-4))).toEqual([89, 45, 89, 255]);
			const half = await render({ width: 4, intensity: 50 });
			expect(Array.from(half.rgba.slice(0, 4))).toEqual([148, 168, 168, 255]);
			expect((await render({ width: 4, intensity: 0 })).rgba).toEqual(rgba);
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it("reuses film soft-light surfaces across odd-sized frame changes", async () => {
		const profile = INDEPENDENT_GRAPH_PROFILES.find(
			(p) => p.kind === "film-soft-light"
		)!;
		const session = await createIndependentFilterSession({
			identity: profile,
			graph: {
				profile,
				cube: { size: 64, values: new Float32Array(64 ** 3 * 3) },
				overlay: {
					width: 512,
					height: 512,
					rgba: new Uint8Array(512 * 512 * 4).fill(255),
				},
			},
		});
		const render = async ({
			width,
			height,
		}: {
			width: number;
			height: number;
		}) => {
			const rgba = new Uint8Array(width * height * 4).fill(255);
			const result = await session.render({
				...profile,
				width,
				height,
				rgba,
				intensity: 100,
			});
			expect(result.rgba.length).toBe(rgba.length);
			for (let i = 0; i < result.rgba.length; i += 4) {
				expect(Array.from(result.rgba.slice(i, i + 4))).toEqual([
					69, 69, 69, 255,
				]);
			}
		};
		try {
			await render({ width: 5, height: 3 });
			await render({ width: 1, height: 1 });
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it("retains only resampling for both truncated KV5D radii", async () => {
		const profile = INDEPENDENT_GRAPH_PROFILES.find(
			(p) => p.detailVariant === "resample-900"
		)!;
		const session = await createIndependentFilterSession({
			graph: { profile, cube },
			identity: profile,
		});
		const renderBars = async ({ width }: { width: number }) => {
			const rgba = new Uint8Array(width * 4);
			for (let i = 0; i < width; i++) {
				const value = i % 2 ? 192 : 64;
				rgba.set([value, value, value, 255], i * 4);
			}
			const result = await session.render({
				...profile,
				width,
				height: 1,
				rgba,
				intensity: 100,
			});
			return Array.from(result.rgba.slice(8, 16));
		};
		try {
			expect(await renderBars({ width: 900 })).toEqual([
				64, 64, 64, 255, 192, 192, 192, 255,
			]);
			expect(await renderBars({ width: 450 })).toEqual([
				96, 96, 96, 255, 160, 160, 160, 255,
			]);
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it("retains the mask-invariant tiled shader's premultiplied alpha clamp", async () => {
		const session = await createIndependentFilterSession({
			graph: {
				cube,
				profile: { ...base, kind: "mask-invariant", alphaWeighted: false },
			},
			identity: base,
		});
		try {
			const result = await session.render({
				...base,
				width: 1,
				height: 1,
				rgba: new Uint8Array([200, 128, 64, 128]),
				intensity: 37,
			});
			expect(Array.from(result.rgba)).toEqual([128, 128, 64, 128]);
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it.each([
		false,
		true,
	])("preserves direct sampler coordinates and alpha weight=%s", async (alphaWeighted) => {
		const graph: IndependentGraphData = {
			cube,
			profile: { ...base, kind: "direct", alphaWeighted },
		};
		const session = await createIndependentFilterSession({
			graph,
			identity: base,
		});
		try {
			const rgba = new Uint8Array([64, 128, 191, 128]);
			const result = await session.render({
				...base,
				width: 1,
				height: 1,
				rgba,
				intensity: 100,
			});
			const weight = alphaWeighted ? 128 / 255 : 1;
			const expected = [64, 128, 191].map((n) =>
				Math.round(
					n + (Math.min(1, Math.max(0, (n / 255) * 2 - 0.5)) * 255 - n) * weight
				)
			);
			for (let c = 0; c < 3; c++)
				expect(Math.abs(result.rgba[c] - expected[c])).toBeLessThanOrEqual(1);
			expect(result.rgba[3]).toBe(128);
			expect(result.provider).toBe("qcut-metal-graph-v1");
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it.each([
		{ kind: "tiled-alpha", alphaWeighted: true },
		{ kind: "detail-chain", alphaWeighted: true },
		{ kind: "detail-chain", alphaWeighted: false },
	] as const)("applies partial alpha and strength for $kind weighted=$alphaWeighted", async ({
		kind,
		alphaWeighted,
	}) => {
		const invertedCube = {
			...cube,
			values: Float32Array.from(cube.values, (value) => 1 - value),
		};
		const session = await createIndependentFilterSession({
			graph: {
				cube: invertedCube,
				profile: { ...base, kind, alphaWeighted },
			},
			identity: base,
		});
		try {
			const rgba = new Uint8Array([64, 128, 191, 128]);
			const result = await session.render({
				...base,
				width: 1,
				height: 1,
				rgba,
				intensity: 37,
			});
			const weight = 0.37 * (alphaWeighted ? 128 / 255 : 1);
			for (let channel = 0; channel < 3; channel++) {
				const expected = Math.round(
					rgba[channel] + (255 - 2 * rgba[channel]) * weight
				);
				expect(Math.abs(result.rgba[channel] - expected)).toBeLessThanOrEqual(
					1
				);
			}
			expect(result.rgba[3]).toBe(128);
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it.each([
		"sharpen",
		"vignette",
		"soften",
		"detail-chain",
		"spring",
		"tiled-alpha",
		"edge-camera",
		"edge-glow",
		"edge-soft-light",
		"mask-invariant",
		"mask-invariant-sharpen",
	] as const)("handles %s source switches and zero strength", async (kind) => {
		const graph: IndependentGraphData = {
			cube,
			profile: { ...base, kind, alphaWeighted: false },
			...(kind === "vignette"
				? {
						overlay: {
							width: 1,
							height: 1,
							rgba: new Uint8Array([0, 0, 0, 64]),
						},
					}
				: {}),
		};
		const session = await createIndependentFilterSession({
			graph,
			identity: base,
		});
		try {
			const rgba = new Uint8Array(17 * 9 * 4);
			for (let i = 0; i < rgba.length; i += 4)
				rgba.set([i % 256, 128, 220, 255], i);
			const request = { ...base, width: 17, height: 9, rgba, intensity: 100 };
			const a = await session.render(request);
			if (kind === "tiled-alpha" || kind === "mask-invariant")
				expect(a.rgba).toEqual(rgba);
			else expect(a.rgba).not.toEqual(rgba);
			const transparent = new Uint8Array([20, 50, 80, 0]);
			expect(
				(
					await session.render({
						...request,
						width: 1,
						height: 1,
						rgba: transparent,
						intensity: 0,
					})
				).rgba
			).toEqual(transparent);
			expect((await session.render(request)).rgba).toEqual(a.rgba);
			await expect(
				session.render({ ...request, version: "wrong" })
			).rejects.toThrow();
		} finally {
			await session.dispose();
		}
	}, 120_000);
});
