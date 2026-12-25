// @vitest-environment node
import { describe, expect, it } from "vitest";
import { portraitVideoGraph } from "../qcut-independent-effect/portrait-video.js";
import { PORTRAIT_VIDEOS } from "../qcut-independent-effect/portrait-video-presets.js";

const [doves, packets, butterflies, feathers] = PORTRAIT_VIDEOS;
function graph({
	profile,
	values = [],
	script = Buffer.alloc(0),
	frameRate = 4,
}: {
	profile: (typeof PORTRAIT_VIDEOS)[number];
	values?: number[];
	script?: Buffer;
	frameRate?: number;
}) {
	return portraitVideoGraph({
		profile,
		values,
		script,
		frameRate,
		width: 480,
		height: 640,
		shaders: profile.shaders.map(() =>
			Buffer.from(
				"varying vec2 sucaiUV; uniform float filterInsProgress; void main(){}"
			)
		),
	});
}

describe("portrait video occlusion", () => {
	it("holds the doves while keeping the subject in front of the back plane only", () => {
		const g = graph({ profile: doves });
		expect(g.indices({ seconds: 4 })).toEqual({
			clips: [103, 103],
			streams: [],
		});
		expect(g.indices({ seconds: 0 })).toEqual({ clips: [0, 0], streams: [] });
		expect(g.passes.map((p) => p.inputs)).toEqual([
			{ mattingTex: -1, inputImageTexture: 0, filterTex: -2, _MainTex2: -3 },
			{ inputImageTexture: 1, _MainTex2: -4 },
		]);
	});
	it("loops the mixed 60/30 fps plates and PNG strips independently on seeks", () => {
		const g = graph({ profile: packets });
		expect(g.indices({ seconds: 4 })).toEqual({
			clips: [9, 4],
			streams: [5, 5],
		});
		expect(g.indices({ seconds: 0.5 })).toEqual({
			clips: [28, 13],
			streams: [14, 14],
		});
		expect(
			g.passes.map((p) => [p.inputs._MainTex, p.inputs._MainTex2])
		).toEqual([
			[-3, -5],
			[-4, -6],
		]);
		expect(
			g.timing({ seconds: 4.75, time: 4.75, duration: 5 }).readFloatLE(0)
		).toBeCloseTo(0.5);
	});
	it("keeps the butterfly glow on the front sequence when the back video wraps", () => {
		const g = graph({ profile: butterflies, values: [1, 1, 0.25] });
		expect(g.indices({ seconds: 1.6 })).toEqual({
			clips: [3, 95],
			streams: [96],
		});
		expect(g.passes[1].uniforms.lightm).toBe(0.25);
		expect(g.passes[1].inputs).toEqual({
			inputImageTexture: 1,
			_MainTex: -3,
			_MainTex2: -5,
		});
	});
	it("reads the feather remap, then restarts each video after the intro", () => {
		const rows = Array.from(
			{ length: 22 },
			(_, n) =>
				"{{0.33,0,0.66,1,},{" +
				n +
				"," +
				(n + 1) +
				",},{{1,},{1,},},{6417,},{0,},},"
		);
		const script = Buffer.from(
			['["ADBE_Time_Remapping_0_0"]={', ...rows, "},"].join("\n")
		);
		const g = graph({ profile: feathers, script, values: [0, 0] });
		expect(g.passes[0].source).toContain("pixel*=pixel.a;");
		expect(g.passes[1].source).not.toContain("pixel*=pixel.a;");
		const defaultRate = graph({ profile: feathers, script, frameRate: 2 });
		expect(defaultRate.indices({ seconds: 12 }).clips).toEqual([110, 110, 107]);
		expect(defaultRate.indices({ seconds: 59 }).clips.slice(0, 2)).toEqual([
			16, 16,
		]);
		expect(g.indices({ seconds: 1 })).toEqual({
			clips: [29, 29, 29],
			streams: [],
		});
		expect(g.indices({ seconds: 8 })).toEqual({
			clips: [15, 15, 15],
			streams: [],
		});
		expect(g.passes[1].inputs).toMatchObject({
			inputtex: 1,
			mattingTex: -1,
			_MainTex2: -4,
		});
	});
	it("reconstructs the first request of each lap across long forward and backward seeks", () => {
		const g = graph({ profile: packets, frameRate: 2 });
		expect(g.indices({ seconds: 139 }).clips).toEqual([89, 45]);
		expect(g.indices({ seconds: 54 }).clips).toEqual([30, 15]);
		expect(g.indices({ seconds: 56.5 }).clips[1]).toBe(90);
		expect(g.indices({ seconds: 2 }).clips[1]).toBe(58);
		expect(g.indices({ seconds: 139 }).clips).toEqual([89, 45]);
		const b = graph({ profile: butterflies, frameRate: 2 });
		expect(b.indices({ seconds: 19 }).clips[0]).toBe(15);
		expect(b.indices({ seconds: 37.5 }).clips[0]).toBe(15);
	});
	it("rejects invalid animation inputs before decoding", () => {
		expect(() => graph({ profile: feathers })).toThrow();
		expect(() => graph({ profile: packets, frameRate: 0 })).toThrow(RangeError);
		expect(() => graph({ profile: packets, values: [Number.NaN] })).toThrow(
			RangeError
		);
		expect(() =>
			graph({ profile: packets }).indices({ seconds: -0.001 })
		).toThrow(RangeError);
	});
});
