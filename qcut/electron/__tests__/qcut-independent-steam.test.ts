// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import {
	encodeIndependentGraph,
	hashIndependentGraphAssets,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";
import {
	createSteamDecoder,
	STEAM_PATHS,
	steamFrameIndex,
} from "../qcut-independent-filter/steam-sequence.js";

const profile = INDEPENDENT_GRAPH_PROFILES.find(
	(p) => p.kind === "steam-sequence"
)!;
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3) };

function sequenceFixture() {
	const canvas = createCanvas(900, 900);
	const empty = canvas.toBuffer("image/png");
	const context = canvas.getContext("2d");
	context.fillStyle = "white";
	context.fillRect(0, 0, 900, 900);
	const white = canvas.toBuffer("image/png");
	return STEAM_PATHS.map((_, index) => (index === 0 ? white : empty));
}

describe("steam sequence", () => {
	it("matches native half-frame boundaries, loops and reverse seeks", () => {
		const times = [
			0,
			0.01644,
			0.01646,
			0.05,
			2,
			2.95,
			2.9502,
			2.95023,
			89 / 30,
			3,
			3.5,
			4,
			6,
			3600,
		];
		const expected = [0, 0, 1, 1, 60, 88, 88, 0, 0, 1, 16, 31, 2, 43];
		const trace = [...times, ...times.slice().reverse()];
		expect(
			trace.map((timestampSeconds) => steamFrameIndex({ timestampSeconds }))
		).toEqual([...expected, ...expected.slice().reverse()]);
		for (const timestampSeconds of [-1, Number.NaN, Number.POSITIVE_INFINITY])
			expect(() => steamFrameIndex({ timestampSeconds })).toThrow("timestamp");
	});

	it("pins the LUTs and every ordered frame including the loop tail", async () => {
		expect(profile).toMatchObject({
			resourceId: "7463372376038755603",
			version: "7512302ec39fcf1c3fe8eb3d88015094",
		});
		const root = await mkdtemp(join(tmpdir(), "qcut-steam-"));
		const feature = join(root, "AmazingFeature");
		try {
			await Promise.all(
				["resource/images", "effects/LumiLvFilter/image", "seq/yanwu"].map(
					(dir) => mkdir(join(feature, dir), { recursive: true })
				)
			);
			await Promise.all(
				[
					"resource/images/filter.png",
					"effects/LumiLvFilter/image/filter.png",
					...STEAM_PATHS,
				].map((path) => writeFile(join(feature, path), path))
			);
			const before = await hashIndependentGraphAssets({ root, profile });
			const last = join(feature, "seq/yanwu/yanwu_88.png");
			await writeFile(last, "different");
			expect(await hashIndependentGraphAssets({ root, profile })).not.toBe(
				before
			);
			await rm(last);
			await expect(
				hashIndependentGraphAssets({ root, profile })
			).rejects.toThrow();
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	}, 30_000);

	it("rejects missing, mismatched and malformed overlays before rendering", async () => {
		const sequence = sequenceFixture();
		const graph = { profile, cube, sequence };
		expect(encodeIndependentGraph({ graph }).readUInt32LE(0)).toBe(15);
		for (const invalid of [
			{ profile, cube },
			{ ...graph, sequence: sequence.slice(1) },
			{ ...graph, profile: { ...profile, kind: "direct" as const } },
			{ ...graph, cube: { ...cube, size: 32 } },
		])
			expect(() => encodeIndependentGraph({ graph: invalid })).toThrow("steam");
		sequence[1] = createCanvas(1, 1).toBuffer("image/png");
		const decode = createSteamDecoder({ sequence });
		await expect(decode({ timestampSeconds: 1 / 30 })).rejects.toThrow(
			"dimensions"
		);
		expect((await decode({ timestampSeconds: 0 }))[3]).toBe(255);
	});

	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"swaps premultiplied frames without desynchronizing bypass or backward seeks",
		async () => {
			const session = await createIndependentFilterSession({
				identity: profile,
				graph: { profile, cube, sequence: sequenceFixture() },
			});
			const rgba = new Uint8Array([0, 0, 0, 255]);
			const render = async ({
				time,
				intensity = 100,
			}: {
				time: number;
				intensity?: number;
			}) => {
				const output = await session.render({
					...profile,
					width: 1,
					height: 1,
					rgba,
					timestampSeconds: time,
					intensity,
				});
				expect(output.maskProvider).toBeUndefined();
				return Array.from(output.rgba);
			};
			try {
				expect(await render({ time: 0 })).toEqual([255, 255, 255, 255]);
				expect(await render({ time: 3 })).toEqual([0, 0, 0, 255]);
				expect(await render({ time: 0, intensity: 0 })).toEqual([0, 0, 0, 255]);
				expect(await render({ time: 0, intensity: 50 })).toEqual([
					192, 192, 192, 255,
				]);
				expect(await render({ time: 89 / 30 })).toEqual([255, 255, 255, 255]);
			} finally {
				await session.dispose();
			}
		},
		120_000
	);
});
