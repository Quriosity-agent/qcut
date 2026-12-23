// @vitest-environment node
import { describe, expect, it } from "vitest";
import { usesNativeIntensityEvent } from "../../scripts/jianying-filter-parity/hybrid-reference.js";
import { encodeIndependentGraph } from "../qcut-independent-filter/graph-data.js";
import { COREML_DUAL_PROFILES } from "../qcut-independent-filter/graph-profiles-dual-coreml.js";
import { INDEPENDENT_INVARIANT_PROFILES } from "../qcut-independent-filter/graph-profiles-invariant.js";
import { supportsFilterSkin } from "../qcut-independent-filter/lut-catalog.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(1) };
const types = ["half", "short-720"] as const;
function lightProfile({ scale }: { scale: (typeof types)[number] }) {
	const profile = COREML_DUAL_PROFILES.find(
		(p) => p.dualLut?.softLight === scale
	);
	if (!profile) throw new Error("Missing soft light profile");
	return profile;
}

describe("independent skin and soft light routing", () => {
	it("keeps measured packages on Core ML and sends both intensity events for light passes", () => {
		expect(COREML_DUAL_PROFILES).toHaveLength(9);
		expect(COREML_DUAL_PROFILES.filter(usesNativeIntensityEvent)).toHaveLength(
			5
		);
		for (const profile of COREML_DUAL_PROFILES) {
			const { resourceId } = profile;
			for (const maskProvider of [
				"qcut-onnx-skin-v1",
				"jianying-local-skin-v1",
				"qcut-coreml-skin-v1",
			] as const)
				expect(supportsFilterSkin({ maskProvider, resourceId })).toBe(
					maskProvider === "qcut-coreml-skin-v1"
				);
			expect(usesNativeIntensityEvent(profile)).toBe(
				Boolean(profile.dualLut?.softLight)
			);
		}
	});
	it("selects the referenced VF texture without allocating a skin graph", () => {
		const profile = INDEPENDENT_INVARIANT_PROFILES.find(
			(p) => p.maskInvariant === "skin-only-vf"
		)!;
		expect(profile.title).toBe("月辉");
		const graph = { profile, cube };
		const data = encodeIndependentGraph({ graph });
		expect(data.readUInt32LE(0)).toBe(0);
		expect(data.readUInt32LE(20)).toBe(1);
		expect(() =>
			encodeIndependentGraph({
				graph: { ...graph, profile: { ...profile, alphaWeighted: true } },
			})
		).toThrow(/skin-only/);
	});
	it.each(
		types
	)("encodes %s and rejects a mismatched sampling mode, strengths or topology", (scale) => {
		const profile = lightProfile({ scale });
		const graph = { profile, cube, skinCube: cube };
		const data = encodeIndependentGraph({ graph });
		expect(data.readUInt32LE(20)).toBe(scale === "half" ? 16 : 17);
		for (const change of [
			{ format: "tiled" },
			{ sharpen: 0.1 },
			{ cornerStages: 3 },
			{ backgroundStrength: 0.1 },
			{ clampAlpha: true },
		] as const) {
			const altered = {
				...profile,
				dualLut: { ...profile.dualLut!, ...change },
			};
			expect(() =>
				encodeIndependentGraph({ graph: { ...graph, profile: altered } })
			).toThrow(/soft light/);
		}
	});
});

describe.skipIf(
	process.platform !== "darwin" ||
		process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
)("soft light Metal", () => {
	it.each(
		types
	)("renders %s with odd dimensions and preserves alpha", async (scale) => {
		const profile = lightProfile({ scale });
		const session = await createIndependentFilterSession({
			graph: { profile, cube, skinCube: cube },
			identity: profile,
			maskSource: {
				provider: "qcut-coreml-skin-v1",
				render: async () => ({
					width: 1,
					height: 1,
					bytes: new Uint8Array([255]),
					orientation: "bottom-left",
				}),
				dispose: async () => {},
			},
		});
		try {
			const rgba = new Uint8Array(7 * 5 * 4);
			for (let i = 0; i < rgba.length; i += 4) rgba.set([40, 50, 60, 255], i);
			const input = { ...profile, width: 7, height: 5, rgba };
			expect((await session.render({ ...input, intensity: 0 })).rgba).toEqual(
				rgba
			);
			const full = await session.render({ ...input, intensity: 100 });
			expect(full.maskProvider).toBe("qcut-coreml-skin-v1");
			expect(full.rgba.every((v) => v >= 254)).toBe(true);
			const partial = await session.render({ ...input, intensity: 25 });
			expect(partial.rgba[0]).toBeGreaterThan(40);
			expect(partial.rgba[0]).toBeLessThan(200);
			expect(partial.rgba[3]).toBe(255);
		} finally {
			await session.dispose();
		}
	}, 120000);
});
