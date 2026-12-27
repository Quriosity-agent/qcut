// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { PORTRAIT_DUST } from "../qcut-independent-effect/portrait-dust-presets.js";
import {
	dustCenter,
	dustMotion,
	portraitDust,
} from "../qcut-independent-effect/portrait-dust.js";
import { subpixelPoints } from "../qcut-independent-effect/procedural-points.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const keys = [
	"LumiDust_48-effect1#progress",
	"LumiDeepGlow_48-effect2#exposure",
	"LumiPortraitEraser_28-effect0#opacity",
	"LumiGaussianBlur_28-effect1#blurIntensity",
];
const script = Buffer.from(
	"local ae_keyframes={" +
		keys
			.map((key) => '["' + key + '#number"]={{{0,0,1,1},{0,90},{{0},{100}}}}')
			.join(",") +
		"}"
);
const frame = { seconds: 1, duration: 3, time: 24 };
const matte = {
	width: 8,
	height: 8,
	bytes: new Uint8Array(64),
	orientation: "top-left" as const,
	subjectBounds: { left: 1, top: 1, right: 4, bottom: 4 },
};

describe("portrait particle emitter", () => {
	it("uses 360 sampling with precoverage bounds", () => {
		const [profile] = PORTRAIT_DUST;
		expect(profile.shaders).toHaveLength(25);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect-region",
			short: 360,
		});
		expect(() =>
			portraitDust({
				script,
				width: 480,
				height: 640,
				shaders: [],
				values: [],
				readMask: () => matte,
			})
		).toThrow(/materials/);
	});
	it("keeps the initial pivot through tracking changes and creates a fresh pivot for a new graph", () => {
		const readMask = vi.fn(() => matte);
		const center = dustCenter({ readMask });
		expect(center()).toEqual([-0.375, 0.375]);
		readMask.mockReturnValue({
			...matte,
			subjectBounds: { left: 5, top: 5, right: 8, bottom: 8 },
		});
		expect(center()).toEqual([-0.375, 0.375]);
		expect(readMask).toHaveBeenCalledTimes(1);
		expect(dustCenter({ readMask })()).toEqual([0.5, -0.5]);
	});
	it("starts at the origin if the first frame contains no person", () => {
		let found = false;
		const center = dustCenter({
			readMask: () => (found ? matte : { ...matte, subjectBounds: null }),
		});
		expect(center()).toEqual([0, 0]);
		found = true;
		expect(center()).toEqual([0, 0]);
	});
	it("keeps glow, grain and scale independent of the animation clock", () => {
		const baseline = dustMotion({ script, values: [] });
		const adjusted = dustMotion({ script, values: [0, 1 / 3, 0.5, 1, 0] });
		expect(adjusted.points(frame)).toBeCloseTo(baseline.points(frame));
		expect(adjusted.points(frame)).toBeGreaterThan(0);
		expect(adjusted.exposure(frame)).toBeCloseTo(baseline.exposure(frame) / 2);
		expect(adjusted).toMatchObject({ size: 4, complexity: 4, texture: 0 });
		expect(baseline).toMatchObject({ size: 1, complexity: 8, texture: 1 });
		for (const input of [NaN, -0.1, 1.1, Infinity])
			expect(() => dustMotion({ script, values: [input] })).toThrow(RangeError);
	});
	it("retains fractional pixel centers in the GL point pass", () => {
		const vertex = Buffer.from(
			"#version 300 es\nuniform float progress;uniform vec4 u_ScreenParams;void main(){gl_PointSize=progress+float(gl_InstanceID);}"
		);
		const fragment = Buffer.from(
			"#version 300 es\nvoid main(){vec2 p=gl_PointCoord;}"
		);
		const options = { vertex, fragment, replace: { progress: "qClock.x" } };
		const program = subpixelPoints(options);
		expect(program.vertex).toContain("gl_VertexID");
		expect(program.vertex).toContain("ceil(gl_PointSize)");
		expect(program.source).toContain("gl_FragCoord.xy-qSprite.xy");
		expect(program.source).not.toContain("gl_PointCoord");
		expect(() =>
			subpixelPoints({ ...options, fragment: Buffer.alloc(0) })
		).toThrow(/point material/);
	});
});
