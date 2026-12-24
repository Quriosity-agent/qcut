// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	lumiPhase,
	lumiTween,
} from "../qcut-independent-effect/lumi-material.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";
import {
	screenFragment,
	splitMotion,
} from "../qcut-independent-effect/scene-screen.js";
import { SCENE_SCREEN_PRESETS } from "../qcut-independent-effect/scene-screen-presets.js";
import { sceneGrid } from "../qcut-independent-effect/scene-surface.js";

describe("projected local scenes", () => {
	it("selects the wide clock only for scenes using its speed curve", () => {
		const phase = ({ seconds, speed }: { seconds: number; speed: number }) =>
			lumiPhase({ seconds, speed, wideRange: true });
		expect(phase({ seconds: 4.93, speed: 0 })).toBeCloseTo(0.5, 9);
		expect(phase({ seconds: 0.079, speed: 1 })).toBeCloseTo(0.5, 9);
		expect(phase({ seconds: 3.7500004, speed: 0.5 })).toBe(0.25);
		expect(lumiPhase({ seconds: 0.75, speed: 1 })).toBe(0.5);
		expect(() => phase({ seconds: 0, speed: 1.01 })).toThrow(
			"Invalid effect clock"
		);
		expect(() => phase({ seconds: NaN, speed: 0.5 })).toThrow(
			"Invalid effect clock"
		);
		expect(lumiTween({ phase: 0, clock: "delayed" }).progress).toBeCloseTo(
			0.000971428584,
			9
		);
		expect(lumiTween({ phase: 0, clock: "linear" }).progress).toBe(0);
	});
	it("preserves panel separation, hold and reverse seeks", () => {
		for (const horizontal of [true, false]) {
			const sample = ({ ms }: { ms: number }) =>
				splitMotion({ phase: ms / 1200, horizontal });
			expect(sample({ ms: 600 })).toBeCloseTo(
				horizontal ? 8.0052576 : 10.006572,
				5
			);
			expect(sample({ ms: 1160 })).toBe(sample({ ms: 0 }));
			expect(sample({ ms: 60 })).toBe(sample({ ms: 0 }));
			expect(sample({ ms: 300 })).toBeCloseTo(sample({ ms: 900 }), 5);
			expect(sample({ ms: 0 })).toBeCloseTo(5.003286, 5);
		}
	});
	it("keeps the projected noise grid diagonal and exact UV endpoints", () => {
		const {
			geometry: { points, indices },
		} = sceneGrid();
		expect(points.length).toBe(202 * 4 * 4);
		expect(indices.length).toBe(600 * 2);
		expect([0, 1, 2, 3, 4, 5].map((k) => indices.readUInt16LE(k * 2))).toEqual([
			0, 1, 2, 2, 1, 3,
		]);
		expect(indices.readUInt16LE(indices.length - 2)).toBe(201);
		expect(points.readFloatLE(0)).toBe(-5);
		expect(points.readFloatLE(points.length - 8)).toBe(1);
	});
	it("rejects executable input and missing clocks before preparing the pass", () => {
		const program = (body: string) =>
			"exports.source=`varying vec2 vUv;" + body + "`;";
		const kind = "shock-jitter";
		const text = program(
			"uniform float progress;void main(){gl_FragColor=vec4(progress);}"
		);
		expect(screenFragment({ text, kind })).toContain("qcutPixel.a=1.;");
		expect(screenFragment({ text, kind: "noisy-signal" })).toContain(
			"1.-qcutPixel.a"
		);
		expect(() =>
			screenFragment({ text: program("void main(){}"), kind })
		).toThrow("Missing scene clock");
		expect(() => screenFragment({ text: text + "unsafe()", kind })).toThrow(
			"Unexpected effect source"
		);
	});
	it("makes each validated local profile addressable once", () => {
		const { effects } = independentEffectLibrary();
		for (const profile of SCENE_SCREEN_PRESETS) {
			expect(
				effects.filter((p) => p.effectId === profile.effectId)
			).toHaveLength(1);
			for (const pin of [profile.fragment, ...profile.stages])
				expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
});
