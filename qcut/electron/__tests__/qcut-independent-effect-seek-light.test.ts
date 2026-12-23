// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { lightGraph } from "../qcut-independent-effect/seek-light.js";
import { SEEK_LIGHT_PRESETS } from "../qcut-independent-effect/seek-light-presets.js";
import { decodeMaterialTextures } from "../qcut-independent-effect/screen-asset.js";
vi.mock("../qcut-independent-effect/texture-asset.js", () => ({
	decodeEffectImage: async () =>
		Buffer.from([1, 2, 3, 128, 1, 2, 3, 255, 1, 2, 3, 0]),
}));

const motion = ["move", "alpha", "shift_c"]
	.map((name) => {
		const values = Array.from({ length: 62 }, (_, index) =>
			name === "move" ? `{x = ${index},y = -1e-2}` : String(index / 100)
		);
		return `local ${name} = {\n${values.join(",\n")}\n}`;
	})
	.join("\n");
const settings = {
	width: 321,
	height: 181,
	frameRate: 12,
	values: [],
	fragments: [
		"varying vec2 textureCoordinate; uniform vec2 shift_r; void main(){float color_r=1.;}",
		"varying vec2 blurCoordinates[9];void main() {}",
		"uniform float alpha;void main(){gl_FragColor  = resultColor;}",
	].map((text) => Buffer.from(text)),
	animation: motion,
};
describe.each(SEEK_LIGHT_PRESETS)("light material $kind", (profile) => {
	it("uses pinned local data and backward pass edges", () => {
		const pins = [
			profile.fragment,
			...profile.stages,
			...profile.textures,
			...("animation" in profile ? [profile.animation] : []),
		];
		for (const pin of pins) {
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
			expect(pin.file.split("/")).not.toContain("..");
		}
		const { passes } = lightGraph({ ...settings, kind: profile.kind });
		for (const [index, pass] of passes.entries())
			for (const input of Object.values(pass.inputs)) {
				expect(input).toBeGreaterThanOrEqual(-profile.textures.length);
				expect(input).toBeLessThanOrEqual(index);
			}
	});
});
describe("light graph controls", () => {
	it("restarts on the 5.05 second boundary and holds the most recent sample during the pause", () => {
		const { clock } = lightGraph({ ...settings, kind: "uneasy", frameRate: 5 });
		expect(clock({ seconds: 3 })).toEqual([2]);
		expect(clock({ seconds: 4.9 })).toEqual([2]);
		expect(clock({ seconds: 5.05 })).toEqual([1]);
		expect(clock({ seconds: 9 })).toEqual(clock({ seconds: 8 }));
		expect(clock({ seconds: 0 })).toEqual([1]);
	});
	it("keeps zero density and intensity for disabled rays", () => {
		const { passes } = lightGraph({
			...settings,
			kind: "angel-rays",
			values: [0],
		});
		expect(passes[0].uniforms.alphaFactor).toBe(0);
		expect(passes[1].uniforms).toMatchObject({ intensity: 0, density: 0 });
	});
	it("applies truncated alpha only to the specified texture", async () => {
		const params = {
			profile: {
				textures: ["blendTexture", "other"].map((name) => ({
					name,
					width: 3,
					height: 1,
				})),
			},
			data: { textures: [Buffer.alloc(1), Buffer.alloc(1)] },
			signal: new AbortController().signal,
		};
		const { pixels } = await decodeMaterialTextures({
			...params,
			premultiply: { name: "blendTexture", rounding: "floor" },
		});
		expect([...pixels[0]]).toEqual([0, 1, 1, 128, 1, 2, 3, 255, 0, 0, 0, 0]);
		expect([...pixels[1]]).toEqual([1, 2, 3, 128, 1, 2, 3, 255, 1, 2, 3, 0]);
		const legacy = await decodeMaterialTextures({
			...params,
			premultiply: "*",
		});
		expect([...legacy.pixels[0]]).toEqual([
			1, 1, 2, 128, 1, 2, 3, 255, 0, 0, 0, 0,
		]);
	});
	it("restores a fresh framebuffer on reverse and skipped frames", () => {
		const { clock, passes } = lightGraph({
			...settings,
			kind: "mermaid",
			values: [0, 0, 0, 0],
		});
		expect(clock({ seconds: 0 })).toEqual([0, -0.01, 0, 0, 0]);
		expect(clock({ seconds: 1 / 12 }).at(-1)).toBe(1);
		expect(clock({ seconds: 0.5 })).toEqual([4, -0.01, 0.04, 0.04, 0]);
		expect(clock({ seconds: 1 / 12 }).at(-1)).toBe(0);
		expect(clock({ seconds: 62 / 8 })).toEqual([0, -0.01, 0, 0, 0]);
		expect(passes[0].source).toContain("discard");
		expect(passes[0].uniforms).toEqual({ scale: 1, red: [-2, 2] });
		expect(passes[1]).toMatchObject({ width: 160, height: 90 });
		expect(passes[2].source).toContain("blurCoordinates[8]=");
		expect(passes[3].source).toContain("srcColor*(1.-resultColor.a)");
	});
	it("rejects incomplete numeric animation tracks without executing Lua", () => {
		expect(() =>
			lightGraph({
				...settings,
				kind: "mermaid",
				animation: motion.replace("1e-2", "unknown"),
			})
		).toThrow("Invalid chromatic motion track");
	});
});

describe("chromatic opening", () => {
	const config = {
		...settings,
		kind: "chromatic-open" as const,
		width: 320,
		height: 180,
	};
	it("applies the authored initial blackout before easing the displacement", () => {
		const { clock } = lightGraph(config);
		expect(clock({ seconds: 0.09 })).toEqual([0, 0]);
		expect(clock({ seconds: 0.1 })[1]).toBeCloseTo(1, 3);
		expect(clock({ seconds: 0.105 })[1]).toBeGreaterThan(0.5);
		expect(clock({ seconds: 0.5 })).toEqual([1, 0]);
		expect(clock({ seconds: 0 })).toEqual([0, 0]);
	});
	it("keeps zero strength, restores source alpha and scales vertical chromatic shift by aspect ratio", () => {
		const flow = Buffer.from(
			"uniform float intensity;uniform float flag;void main(){gl_FragColor=vec4(flag*intensity);}"
		);
		const { clock, passes } = lightGraph({
			...config,
			values: [0, 0, 1, 0, 0],
			fragments: [...settings.fragments.slice(0, 2), flow],
		});
		expect(clock({ seconds: 0.3 })).toEqual([0, 0]);
		expect(clock({ seconds: 0.5 })).toEqual([1, 0]);
		expect(passes[0].uniforms).toMatchObject({
			horizontalMove: 1,
			verticalMove: -320 / 180,
		});
		expect(passes[1].uniforms.alphaFactor).toBe(0);
		expect(passes[2].inputs).toMatchObject({
			original: 0,
			inputImageTexture2: -2,
		});
		expect(passes[2].source).toContain("pixel.a=texture(original,vUv).a");
		expect(passes[2].source).toContain("float intensity=qClock.y");
		expect(() => lightGraph({ ...config, fragments: [] })).toThrow(
			"Missing chromatic layers"
		);
	});
});
