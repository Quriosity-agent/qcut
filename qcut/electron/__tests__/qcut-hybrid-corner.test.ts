// @vitest-environment node
import { describe, expect, it } from "vitest";
import { encodeIndependentGraph } from "../qcut-independent-filter/graph-data.js";
import { DUAL_CORNER_PROFILES } from "../qcut-independent-filter/graph-profiles-dual-corner.js";
import { supportsFilterSkin } from "../qcut-independent-filter/lut-catalog.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(1) };
const overlay = {
	width: 720,
	height: 720,
	rgba: new Uint8Array(720 * 720 * 4).fill(255),
};
const stages = [3, 9, 11, 15] as const;
function graphFor({ variant }: { variant: number }) {
	const profile = DUAL_CORNER_PROFILES.find(
		(entry) => entry.dualLut?.cornerStages === variant
	);
	if (!profile) throw new Error("Missing dual LUT topology");
	return {
		profile,
		cube,
		skinCube: cube,
		overlay: variant & 8 ? overlay : undefined,
	};
}

describe("dual LUT portrait postprocessing", () => {
	it("includes Leica I after cold-start replay and prevents CPU or local mask substitution", () => {
		const ids = new Set(DUAL_CORNER_PROFILES.map((entry) => entry.resourceId));
		expect(ids.size).toBe(16);
		expect(ids.has("7268562944093408523")).toBe(true);
		for (const resourceId of ids) {
			for (const maskProvider of [
				"qcut-onnx-skin-v1",
				"jianying-local-skin-v1",
				"qcut-coreml-skin-v1",
			] as const)
				expect(supportsFilterSkin({ maskProvider, resourceId })).toBe(
					maskProvider === "qcut-coreml-skin-v1"
				);
		}
	});
	it.each([
		...stages,
		27,
	])("encodes stages %i with their own overlay requirement", (variant) => {
		const graph = graphFor({ variant });
		const bytes = encodeIndependentGraph({ graph });
		expect(bytes.readUInt32LE(20)).toBe(variant);
		expect(bytes.readUInt32LE(12)).toBe(graph.overlay?.width ?? 0);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, overlay: graph.overlay ? undefined : overlay },
			})
		).toThrow();
	});
	it("rejects a second sharpening pass, a different grid or an invalid overlay", () => {
		const graph = graphFor({ variant: 15 });
		const { profile } = graph;
		for (const invalid of [
			{
				...graph,
				profile: { ...profile, dualLut: { ...profile.dualLut!, sharpen: 0.4 } },
			},
			{ ...graph, skinCube: { size: 2, values: new Float32Array(24) } },
			{ ...graph, overlay: { ...overlay, height: 719 } },
			{ ...graph, overlay: { ...overlay, rgba: overlay.rgba.slice(1) } },
		])
			expect(() => encodeIndependentGraph({ graph: invalid })).toThrow();
	});
});

describe.skipIf(
	process.platform !== "darwin" ||
		process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
)("Metal dual LUT portrait passes", () => {
	it("advances film grain by timestamp and restores it after seeking", async () => {
		const graph = graphFor({ variant: 27 });
		const session = await createIndependentFilterSession({
			identity: graph.profile,
			graph,
			maskSource: {
				provider: "qcut-coreml-skin-v1",
				render: async () => ({
					width: 1,
					height: 1,
					orientation: "bottom-left",
					bytes: new Uint8Array([255]),
				}),
				dispose: async () => {},
			},
		});
		try {
			const rgba = new Uint8Array(16 * 16 * 4).fill(128);
			const frame = {
				...graph.profile,
				width: 16,
				height: 16,
				rgba,
				intensity: 100,
				timestampSeconds: 0,
			};
			const first = await session.render(frame);
			const next = await session.render({ ...frame, timestampSeconds: 1 / 24 });
			const off = await session.render({ ...frame, intensity: 0 });
			const replay = await session.render(frame);
			expect(off.rgba).toEqual(rgba);
			expect(first.rgba).toEqual(replay.rgba);
			expect(next.rgba).not.toEqual(first.rgba);
			for (let i = 3; i < rgba.length; i += 4) expect(first.rgba[i]).toBe(128);
		} finally {
			await session.dispose();
		}
	}, 120_000);
	it.each(
		stages
	)("applies the atlas and overlay exactly once for %i", async (variant) => {
		const graph = graphFor({ variant });
		const session = await createIndependentFilterSession({
			identity: graph.profile,
			graph,
			maskSource: {
				provider: "qcut-coreml-skin-v1",
				render: async () => ({
					width: 1,
					height: 1,
					orientation: "bottom-left",
					bytes: new Uint8Array([255]),
				}),
				dispose: async () => {},
			},
		});
		try {
			const rgba = new Uint8Array([33, 66, 99, 255]);
			const input = {
				...graph.profile,
				width: 1,
				height: 1,
				intensity: 0,
				rgba,
			};
			expect((await session.render(input)).rgba).toEqual(rgba);
			const result = await session.render({ ...input, intensity: 100 });
			expect(result.maskProvider).toBe("qcut-coreml-skin-v1");
			expect(result.rgba[3]).toBe(255);
			for (const value of result.rgba.slice(0, 3))
				expect(
					Math.abs(value - (graph.overlay ? 128 : 255))
				).toBeLessThanOrEqual(1);
		} finally {
			await session.dispose();
		}
	}, 120_000);
});
