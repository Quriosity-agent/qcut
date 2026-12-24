// @vitest-environment node
import { SEEK_GLITTER_PRESETS } from "../qcut-independent-effect/seek-lighting-animated-presets.js";
import { describe, expect, it } from "vitest";
import {
	requireContinuity,
	retainedHistoryFrames,
} from "../qcut-independent-effect/editor-history.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import {
	glitterGraph,
	isGlitter,
} from "../qcut-independent-effect/seek-lighting-glitter.js";

const [preset] = SEEK_GLITTER_PRESETS;
const shaders = [
	"varying vec2 uv0;",
	"uniform float uniAlphaCurrent;",
	"float f(float gray) { return pow(gray, .45); }",
	"uniform float u_Intensity;",
].map((text) => Buffer.from(text));

function setup({
	frameRate = 24,
	width = 1283,
	height = 721,
	values = [0, 0.75, 0.5],
}: {
	frameRate?: number;
	width?: number;
	height?: number;
	values?: number[];
} = {}) {
	return glitterGraph({ width, height, values, frameRate, shaders });
}

describe("Seek glitter history", () => {
	it("requires a sequential replay when a stacked editor layer seeks", () => {
		const profile = independentEffectProfile(preset);
		expect(isGlitter(profile.kind)).toBe(true);
		expect(isGlitter("glitter")).toBe(false);
		const history = retainedHistoryFrames({ profile });
		expect(history).toBe(1);
		const sequence = {
			layers: [
				{ key: "other", history: 0, frame: 42 },
				{ key: "glitter", history, frame: 17 },
			],
			retained: new Set(["glitter"]),
		};
		expect(() =>
			requireContinuity({ ...sequence, nextFrames: new Map([["glitter", 16]]) })
		).toThrow("QCUT_EFFECT_REPLAY_REQUIRED_17");
		expect(() =>
			requireContinuity({ ...sequence, nextFrames: new Map([["glitter", 17]]) })
		).not.toThrow();
	});
	it("captures two quarter-resolution frames on alternate ticks", () => {
		const { passes, history } = setup();
		expect(history).toEqual({
			frameRate: 24,
			captures: [{ source: 1, depth: 2, stride: 2 }],
		});
		expect(passes[0]).toMatchObject({ width: 320, height: 180 });
		expect(passes[1]).toMatchObject({
			width: 320,
			height: 180,
			history: {
				buf1Texture: { cache: 0, age: 1 },
				buf2Texture: { cache: 0, age: 2 },
			},
		});
		expect(passes[1].source).toContain("qClock.x");
		expect(passes[4].source).toContain("qClock.y");
		expect(passes[4].sourceAlpha).toBe(true);
		expect(passes[5].inputs).toEqual({ original: 0, rendered: 5 });
	});
	it("preserves warmup on repeats and resets on frame gaps or a duration change", () => {
		const { clock } = setup();
		const sequence = [0, 0, 1, 2, 3, 3, 4, 4, 5, 11, 12, 0].map((frame) =>
			clock({ seconds: frame / 24, duration: 2 })
		);
		expect(sequence).toEqual([
			[1, 1],
			[1, 1],
			[1, 0],
			[1, 0],
			[1, 0],
			[1, 0],
			[0.5, 0],
			[0.5, 0],
			[0.5, 0],
			[1, 1],
			[1, 0],
			[1, 1],
		]);
		expect(clock({ seconds: 1 / 24, duration: 3 })).toEqual([1, 1]);
	});
	it("uses the magnitude of signed luminance and the native grid and scale", () => {
		const { passes } = setup({ width: 1, height: 1 });
		expect(passes[0]).toMatchObject({ width: 1, height: 1 });
		for (const [index, count] of [13, 29].entries()) {
			const pass = passes[index + 2];
			expect(pass.source).toContain("pow(abs(gray),");
			expect(pass.inputs).toEqual({ avgTexture: 2, kiraTexture: -2 });
			expect(pass.uniforms).toMatchObject({
				kiraScale: 1.5,
				u_RotateRadian: Math.PI / 2,
				kiraNum: count,
			});
		}
	});
	it("rejects invalid controls, targets and incomplete materials", () => {
		expect(() => setup({ values: [Number.NaN] })).toThrow(RangeError);
		expect(() => setup({ height: 0 })).toThrow(RangeError);
		expect(() =>
			glitterGraph({
				width: 1,
				height: 1,
				frameRate: 24,
				values: [],
				shaders: [],
			})
		).toThrow(/stages/);
	});
});
