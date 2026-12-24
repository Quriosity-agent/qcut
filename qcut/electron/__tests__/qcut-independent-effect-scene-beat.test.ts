// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	presetTrack,
	contrastClock,
	vignetteClock,
	swayClock,
	punchClock,
} from "../qcut-independent-effect/scene-post-clock.js";
import {
	beatGraph,
	isSceneBeat,
} from "../qcut-independent-effect/scene-beat.js";
import { SEEK_PRESETS } from "../qcut-independent-effect/seek-presets.js";
const name = "LumiContrast";
const text =
	'name:"LumiContrast",presetTimeline:{defaultPreset:"none",segments:[{start:50,end:150,fromPreset:"none",toPreset:"low",easing:"exponentialIn"},{start:150,end:350,fromPreset:"low",toPreset:"none",easing:"backOut"}]}';
describe("time-varying scene presets", () => {
	it("keeps the layer dispatcher unambiguous", () => {
		const kinds = SEEK_PRESETS.map((p) => p.kind);
		expect(new Set(kinds).size).toBe(kinds.length);
		expect(isSceneBeat("rhythm-sway")).toBe(true);
		expect(isSceneBeat("impact-pulse")).toBe(true);
		expect(isSceneBeat("punch-zoom")).toBe(false);
	});
	it("uses a ten millisecond hold for mesh animation only", () => {
		const sample = presetTrack({ name, text });
		expect(swayClock({ ms: 59 }).map(Math.abs)).toEqual([0, 0]);
		expect(punchClock({ ms: 59 })).toEqual([1, 1]);
		expect(sample({ ms: 59 })[0]).toBeCloseTo(0.045);
		expect(sample({ ms: 100 })).toEqual([0.25, 0.6, 0.25]);
		expect(sample({ ms: 150 })).toEqual([0.5, 1.2, 0.5]);
		expect(sample({ ms: 250 })).toEqual([0.25, 1.2, 0.5]);
		expect(sample({ ms: 350 })).toEqual([0]);
		expect(sample({ ms: 2900 })).toEqual([0]);
		expect(sample({ ms: 0 })).toEqual([0]);
	});
	it("preserves the endpoint and rejects unverified segments", () => {
		for (const input of [
			text + text,
			text.replace("low", "constructor"),
			text.replace("start:150", "start:1"),
			text.replace("end:350", "end:3500"),
			text.replace("50,", "run(),"),
			text.replace("backOut", "unknown"),
			text.slice(0, -2),
			"",
		]) {
			expect(() => presetTrack({ name, text: input })).toThrow();
		}
	});
	it("keeps position and exposure aligned across the impact and release", () => {
		expect(punchClock({ ms: 1400 })).toEqual([1.1, 0.78]);
		expect(punchClock({ ms: 1460 })).toEqual([1.1, 0.78]);
		expect(punchClock({ ms: 2120 })[0]).toBeCloseTo(0.98, 6);
		expect(punchClock({ ms: 2250 })[0]).toBeGreaterThan(1);
		expect(punchClock({ ms: 2300 })[1]).toBeCloseTo(1, 6);
		const [x, y] = swayClock({ ms: 250 });
		expect(x).toBeCloseTo(0, 6);
		expect(y).toBeGreaterThan(0.01);
		expect(swayClock({ ms: 2900 }).map(Math.abs)).toEqual([0, 0]);
	});
	it("evaluates contrast slopes on both sides of the pivot", () => {
		const a = contrastClock({ values: [0] });
		expect(a[0]).toBeCloseTo(1.03043, 4);
		expect(a[5]).toBe(1);
		expect(a[7]).toBeCloseTo(4.12171, 4);
		const b = contrastClock({ values: [0.25, 0.6, 0.25] });
		expect(b[5]).toBeCloseTo(0.9);
		expect(b[6]).toBe(0.25);
		const c = contrastClock({ values: [0.5, 1.2, 0.5] });
		expect(c[1]).toBeCloseTo(c[3], 6);
		expect(-c[2]).toBeCloseTo(c[4], 6);
		expect(c[5]).toBeCloseTo(1.1);
	});
	it("uses the unscaled midpoint when computing vignette softness", () => {
		const [mid, power, pivot, opacity, mix] = vignetteClock({
			values: [1, 0.5, 0.3, 0.5],
		});
		expect(mid).toBeCloseTo(0.1635, 6);
		expect(power).toBeCloseTo(1 / (0.38 * 0.395 + 0.01), 6);
		expect(pivot).toBeCloseTo(0.5 - 0.17 * 0.395 ** 2, 6);
		expect(opacity).toBeGreaterThan(0.6);
		expect(mix).toBe(1);
		expect(vignetteClock({ values: [0] })[1]).toBe(5);
	});
	it("renders the square post stack before the rectangular composite", () => {
		const stages = Array.from({ length: 8 }, () => Buffer.alloc(0));
		const keys = [
			"pivotSlope",
			"leftSlopeDiff",
			"leftDiff",
			"rightSlopeDiff",
			"rightDiff",
			"intensity",
			"pivot",
			"xFactor",
		];
		stages[0] = Buffer.from(
			"exports.source=" +
				"`" +
				"varying vec2 uv0;" +
				keys.map((k) => "uniform float u_" + k + ";").join("") +
				"void main(){gl_FragData[0]=vec4(1.);}" +
				"`" +
				";"
		);
		stages[1] = Buffer.from(text);
		stages[6] = Buffer.from(
			"fragmentShader:" +
				"`" +
				"varying vec2 uv;void main(){gl_FragColor=vec4(1.);}" +
				"`"
		);
		const args = { width: 1080, height: 1920, stages, values: [0.5] };
		const graph = beatGraph({ ...args, kind: "rhythm-sway" });
		expect(graph.passes).toHaveLength(3);
		expect(graph.passes[0].width).toBe(1024);
		expect(graph.passes[1].inputs).toEqual({ u_inputTexture: 1 });
		expect(graph.passes[1].source).toContain("qExtra.w");
		expect(graph.passes[2].inputs).toEqual({ original: 0, rendered: 2 });
		expect(() => beatGraph({ ...args, kind: "impact-pulse" })).toThrow(
			"Incomplete"
		);
	});
});
