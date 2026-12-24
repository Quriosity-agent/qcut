// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isLighting,
	lightingGraph,
} from "../qcut-independent-effect/seek-lighting.js";
import {
	SEEK_LIGHTING_PRESETS,
	type LightingKind,
} from "../qcut-independent-effect/seek-lighting-presets.js";

function graph({
	kind,
	width = 1920,
	height = 1080,
	values = [],
}: {
	kind: LightingKind;
	width?: number;
	height?: number;
	values?: number[];
}) {
	const preset = SEEK_LIGHTING_PRESETS.find((entry) => entry.kind === kind);
	if (!preset) throw new Error("Missing test preset.");
	const shaders = [preset.fragment, ...preset.stages].map((pin) =>
		Buffer.from(
			pin.file.endsWith(".vert")
				? "attribute vec3 attPosition;"
				: "varying vec2 uv; uniform float iTime; uniform mediump int u_isDisplayHour; void main(){}"
		)
	);
	return lightingGraph({ kind, width, height, values, shaders });
}
describe("Seek lighting materials", () => {
	it.each(SEEK_LIGHTING_PRESETS)("binds only declared inputs for $name", ({
		kind,
		textures,
		fragment,
		stages,
	}) => {
		expect(isLighting(kind)).toBe(true);
		for (const pin of [fragment, ...stages, ...textures]) {
			expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
		}
		const { passes } = graph({ kind });
		for (const [index, pass] of passes.entries()) {
			for (const n of Object.values(pass.inputs)) {
				expect(n).toBeLessThanOrEqual(index);
				expect(n).toBeGreaterThanOrEqual(-textures.length);
			}
		}
		expect(passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: passes.length - 1,
		});
	});
	it("distinguishes absent bokeh sliders from explicit zero and resolves to the sharp pass", () => {
		const kind = "opening-bokeh";
		const { passes, clock } = graph({ kind, width: 321, height: 181 });
		expect(passes[0].uniforms.horzR).toBe(0.5);
		expect(passes[1].uniforms.noiseIns).toBe(-0.1);
		expect(passes[2]).toMatchObject({
			width: 176,
			height: 99,
			uniforms: { blurIntensity: 1 },
		});
		expect(passes[4].inputs).toEqual({ detail: 2, u_albedo: 4 });
		expect(clock({ seconds: 0.875, duration: 2 })).toEqual([0.0625]);
		expect(clock({ seconds: 7, duration: 10 })).toEqual([0]);
		const zero = graph({ kind, width: 1, height: 1, values: [0, 0, 0, 0, 0] });
		expect(zero.passes[1].uniforms).toMatchObject({
			noiseIns: 0.55,
			filterIns: 0,
		});
		expect(zero.passes[2]).toMatchObject({
			width: 1,
			height: 1,
			uniforms: { lightIns: 0, blurIntensity: 6.5 },
		});
		expect(zero.clock({ seconds: 1.75, duration: 2 })).toEqual([0.0625]);
	});
	it.each([
		{ selector: 0.2, width: 319, glyph: "Helvetica_32.png" },
		{ selector: 0.4, width: 320, glyph: "Tronica_64.png" },
		{ selector: 0.6, width: 639, glyph: "Barlow_64.png" },
		{ selector: 0.8, width: 640, glyph: "Zapfino_128.png" },
		{ selector: 1, width: 1920, glyph: "Soap_128.png" },
	])("selects $glyph at the native font threshold", ({
		selector,
		width,
		glyph,
	}) => {
		const kind = "timeline-display";
		const { passes } = graph({ kind, width, values: [selector] });
		const textures = SEEK_LIGHTING_PRESETS.find(
			(p) => p.kind === kind
		)?.textures;
		expect(textures?.[-1 - passes[0].inputs.u_fontTex]?.name).toEqual(glyph);
		expect(passes[0].source).toContain("#define u_isDisplayHour int(qClock.w)");
	});
	it("clamps short timer clips, switches to hours, and remaps hue", () => {
		const kind = "timeline-display";
		const { passes, clock } = graph({
			kind,
			width: 400,
			height: 600,
			values: [0, 0, 0, 0, 1, 0, 0.5, 0.5],
		});
		expect(passes[0].uniforms).toMatchObject({
			u_timeScale: 0,
			u_timePos: [-1, -0.55],
			u_color: [0.25, 0.25, 0.25, 1],
		});
		expect(clock({ seconds: 5, duration: 2 })).toEqual([3, 3, 1.5 / 5.1, 0]);
		expect(clock({ seconds: 0.125, duration: 3600 })).toEqual([
			0.125,
			3600,
			1.5 / 3.3,
			1,
		]);
		const red = graph({ kind, values: [0, 0, 0, 0, 0, 1, 1, 1] });
		expect(red.passes[0].uniforms.u_color).toEqual([
			1,
			0,
			expect.closeTo(0, 12),
			1,
		]);
	});
	it("loops projector blur without repeating the first entry", () => {
		const { passes, clock } = graph({ kind: "film-projector" });
		expect(passes[0]).toMatchObject({
			sourceAlpha: true,
			uniforms: { speed: 2 },
		});
		expect(passes[0].vertex).toContain("gl_VertexID");
		expect(passes[3].inputs).toEqual({
			inputImageTexture: 3,
			oriImageTexture: 1,
		});
		expect(clock({ seconds: 2, duration: 8 })).toEqual([1.7, 1, 0, 0]);
		expect(clock({ seconds: 2.97, duration: 8 })[3]).toBeGreaterThan(0);
		expect(clock({ seconds: 3, duration: 8 })).toEqual([-0.3, 0, 6.2, 0]);
	});
	it("feeds stretched noise directly to the water distortion pass", () => {
		const { passes, clock } = graph({
			kind: "water-reflection",
			width: 128,
			height: 72,
			values: [0, 0, 0, 0, 0],
		});
		expect(passes[0]).toMatchObject({ width: 42, height: 72 });
		expect(passes[2]).toMatchObject({
			inputs: { noiseImageTexture: 2, inputImageTexture: 0, myfilter: -1 },
			sourceAlpha: true,
			uniforms: { texOffset: 0, speed: 0.5, centerLine: 0, largeIns: 0 },
		});
		expect(clock({ seconds: 1 / 30, duration: 1 })).toEqual([0.033333]);
	});
	it("rejects invalid stages, dimensions, and controls", () => {
		const kind = "film-projector";
		expect(isLighting("film-projector-unknown")).toBe(false);
		expect(() =>
			lightingGraph({ kind, width: 1, height: 1, values: [], shaders: [] })
		).toThrow(/stages/);
		expect(() => graph({ kind, width: 0 })).toThrow(RangeError);
		for (const v of [-0.01, 1.01, Number.NaN])
			expect(() => graph({ kind, values: [v] })).toThrow(RangeError);
	});
});
