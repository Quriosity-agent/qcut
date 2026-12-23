// @vitest-environment node
import { describe, expect, it } from "vitest";
import { encodeIndependentGraph } from "../qcut-independent-filter/graph-data.js";
import { HYBRID_DUAL_PROFILES } from "../qcut-independent-filter/graph-profiles-dual.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";

const profile = HYBRID_DUAL_PROFILES.find(({ dualLut }) => dualLut?.grain);
if (!profile?.dualLut) throw new Error("Missing grain filter profile.");
const { dualLut } = profile;
const cube = { size: 64, values: new Float32Array(64 ** 3 * 3).fill(99 / 255) };
const graph = { profile, cube, skinCube: cube };

describe("timed grain after dual LUT", () => {
	it("pins the validated graph and rejects incompatible textures or passes", () => {
		expect(profile).toMatchObject({
			resourceId: "7242215081663008056",
			version: "ce111150bd6019fa3023e15cf3feed06",
		});
		const bytes = encodeIndependentGraph({ graph });
		expect(bytes.readUInt32LE(0)).toBe(11);
		expect(bytes.readUInt32LE(20)).toBe(64);
		for (const mismatch of [
			{ clampAlpha: true },
			{ skinStrength: 0.8 },
			{ sharpen: 0.1 },
			{ cornerStages: 3 },
			{ softLight: "half" },
			{ format: "tiled" },
		] as const) {
			const invalid = {
				...profile,
				dualLut: { ...dualLut, ...mismatch },
			};
			expect(() =>
				encodeIndependentGraph({ graph: { ...graph, profile: invalid } })
			).toThrow("grain");
		}
	});
	it.skipIf(
		process.platform !== "darwin" ||
			process.env.QCUT_INDEPENDENT_METAL_TEST !== "1"
	)(
		"matches Swing grain composition through bypass and reverse seek",
		async () => {
			const width = 854;
			const height = 480;
			const rgba = new Uint8Array(width * height * 4).fill(128);
			for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
			const session = await createIndependentFilterSession({
				identity: profile,
				graph,
				maskSource: {
					provider: "qcut-coreml-skin-v1",
					render: async () => ({
						width: 1,
						height: 1,
						orientation: "bottom-left",
						bytes: Uint8Array.of(0),
					}),
					dispose: async () => {},
				},
			});
			const render = ({
				frame,
				intensity = 100,
			}: {
				frame: number;
				intensity?: number;
			}) =>
				session.render({
					resourceId: profile.resourceId,
					version: profile.version,
					width,
					height,
					rgba,
					intensity,
					timestampSeconds: frame / 24,
				});
			try {
				const [start, bypass, moving, seek] = await Promise.all([
					render({ frame: 0 }),
					render({ frame: 4, intensity: 0 }),
					render({ frame: 1 }),
					render({ frame: 0 }),
				]);
				expect(Buffer.from(start.rgba).equals(seek.rgba)).toBe(true);
				expect(Buffer.from(bypass.rgba).equals(rgba)).toBe(true);
				const red = ({ rgba }: { rgba: Uint8Array }) =>
					Array.from(rgba.slice(0, 48).filter((_, i) => i % 4 === 0));
				expect(start.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
				expect(red(start)).toEqual([
					104, 102, 107, 96, 97, 109, 111, 111, 103, 98, 99, 104,
				]);
				expect(red(moving)).toEqual([
					102, 93, 92, 108, 113, 98, 107, 96, 108, 104, 94, 96,
				]);
			} finally {
				await session.dispose();
			}
		},
		30000
	);
});
