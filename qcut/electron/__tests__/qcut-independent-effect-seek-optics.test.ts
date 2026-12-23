// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	opticsGraph,
	stripClock,
	stripScale,
} from "../qcut-independent-effect/seek-optics.js";
import { SEEK_OPTICS_PRESETS } from "../qcut-independent-effect/seek-optics-presets.js";
import {
	independentEffectProfile,
	independentEffectLibrary,
} from "../qcut-independent-effect/profiles.js";
const stage = Buffer.from(
	"precision highp float;\nvarying vec2 pos;\nuniform vec2 direction;\nuniform float offset;\nvoid main(){gl_FragColor=vec4(pos+direction+offset,0.,1.);}"
);
describe("reproducible lens passes", () => {
	it.each([
		{ width: 1080, height: 1920, base: 0.7 },
		{ width: 640, height: 480, base: 1 },
		{ width: 720, height: 720, base: 1.4 },
		{ width: 1000, height: 1500, base: 0.9 },
	])("uses scene tiling for $width by $height", ({ width, height, base }) => {
		expect(stripScale({ width, height })).toBeCloseTo(base);
		expect(stripScale({ width, height, size: 0 })).toBeCloseTo(3.5);
	});
	it("reconstructs the ten outline positions without a playback cursor", () => {
		const positions = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) =>
			stripClock({ seconds: k / 8 }).slice(0, 2)
		);
		expect(positions.map(([x, y]) => [x / 0.004, y / 0.004])).toEqual([
			[-1, -1],
			[-1, 1],
			[1, 1],
			[1, -1],
			[0, 0],
			[1, -1],
			[1, 1],
			[-1, 1],
			[-1, -1],
			[0, 0],
			[-1, -1],
		]);
		expect(stripClock({ seconds: 12.875, speed: 1 })[2]).toBe(0.75);
		expect(stripClock({ seconds: 0 })).toEqual([-0.004, -0.004, 0]);
	});
	it("binds the cropped overlay after the LUT and composites over the source", () => {
		const passes = opticsGraph({
			kind: "fisheye-strip",
			width: 128,
			height: 72,
			fragments: [stage, stage],
			values: [0, 0.4, 1, 0.8, 1],
		});
		expect(passes[0].uniforms.uniAlpha).toBe(0.4);
		expect(passes[1].uniforms.value).toBeCloseTo(4.6);
		expect(passes[1].inputs).toMatchObject({
			qOriginal: 0,
			inputImageTexture: 1,
			_MainTex: -2,
		});
		expect(passes[1].source).toContain("qClock.xy");
		expect(passes[1].source).not.toContain("mix(base.rgb,over,pixel.a)");
		expect(passes[1].source).not.toContain("uniform vec2 direction;");
	});
	it("distinguishes saved values from explicit zeros on both lens stages", () => {
		const graph = ({ values }: { values: (number | undefined)[] }) =>
			opticsGraph({
				kind: "fisheye-rim",
				width: 128,
				height: 72,
				fragments: [stage, stage, stage],
				values,
			});
		const untouched = graph({ values: [] }),
			explicit = graph({ values: [0, undefined, 0, 0, 0] });
		expect(untouched[2].source).toContain("mix(base.rgb,over,pixel.a)");
		expect(untouched[1].uniforms.value).toBe(0.1);
		expect(explicit[1].uniforms.value).toBe(0.002);
		expect(untouched[2].uniforms).toMatchObject({
			distortion: 203.2,
			value: 4.5,
			alpha: 1,
		});
		expect(explicit[2].uniforms).toMatchObject({
			distortion: 300,
			value: 13,
			alpha: 0,
		});
		expect(explicit[2].inputs.inputImageTexture).toBe(2);
	});
	it("rejects mismatched stage counts before launching a worker", () => {
		expect(() =>
			opticsGraph({
				kind: "fisheye-strip",
				width: 128,
				height: 72,
				fragments: [stage],
				values: [],
			})
		).toThrow("stage count");
	});
	it.each(SEEK_OPTICS_PRESETS)("requires exact local assets for $name", ({
		effectId,
		kind,
	}) => {
		const item = independentEffectLibrary().effects.find(
			(v) => v.effectId === effectId
		);
		if (!item) throw new Error("Missing optical effect.");
		expect(item.supported).toBe(false);
		expect(independentEffectProfile(item).kind).toBe(kind);
	});
});
