// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	planMultiInput,
	type TimelineInput,
} from "../qcut-independent-effect/multi-input-plan.js";
import { MULTI_INPUT_PRESETS } from "../qcut-independent-effect/multi-input-presets.js";

function clip({
	id,
	seqIn = 0,
	seqOut = 1200,
	layer = 0,
	kind = "video",
	visible = true,
}: Partial<TimelineInput> & { id: string }): TimelineInput {
	return {
		id,
		kind,
		seqIn,
		seqOut,
		trimIn: 120,
		trimOut: 120 + seqOut - seqIn,
		layer,
		visible,
	};
}
const a = clip({ id: "a" });
const b = clip({ id: "b", seqIn: 1000, seqOut: 1800, kind: "sequence" });
const c = clip({ id: "c", seqIn: 2100, seqOut: 3000, kind: "image" });
function template({ name }: { name: string }) {
	const preset = MULTI_INPUT_PRESETS.find((p) => p.name === name);
	if (!preset) throw new Error(name);
	return {
		effectId: preset.effectId,
		packageHash: preset.packageHash,
		seqIn: 100,
		seqOut: 2600,
		instance: 2,
		layer: 3,
	};
}
const cube = template({ name: "立方向下" });
const calendar = template({ name: "挂历翻页" });

describe("multi-input template scheduling", () => {
	it("pins unique templates, honors missing media and rejects unknown revisions", () => {
		expect(new Set(MULTI_INPUT_PRESETS.map((p) => p.effectId)).size).toBe(13);
		for (const p of MULTI_INPUT_PRESETS) {
			const effect = template(p);
			expect(planMultiInput({ effect, clips: [] }).slots).toEqual([]);
			expect(planMultiInput({ effect, clips: [a] }).slots).toHaveLength(
				p.count
			);
			expect(
				planMultiInput({ effect: { ...effect, visible: false }, clips: [a] })
					.slots
			).toEqual([]);
			expect(() =>
				planMultiInput({
					effect: { ...effect, packageHash: "bad" },
					clips: [a],
				})
			).toThrow(/revision/);
		}
	});
	it("splits overlaps without changing media trims, preserves gaps and survives backward seeks", () => {
		const clips = [
			b,
			c,
			a,
			clip({ id: "upper", layer: 1 }),
			clip({ id: "hidden", layer: -1, visible: false }),
			clip({ id: "sound", layer: -2, kind: "audio" }),
		];
		const { sample, slots } = planMultiInput({ effect: calendar, clips });
		expect(
			slots[0].map((s) => [s.sourceId, s.seqIn, s.seqOut, s.trimIn, s.trimOut])
		).toEqual([
			["a", 0, 1100, 120, 1320],
			["b", 1100, 1800, 120, 920],
			["c", 2100, 3000, 120, 1020],
		]);
		expect(
			[1099, 1100, 1800, 2100, 2600, 99, 100].map(
				(timeUs) => sample({ timeUs }).inputs[0]?.sourceId
			)
		).toEqual(["a", "b", undefined, "c", undefined, undefined, "a"]);
		expect([a.seqOut, b.seqIn]).toEqual([1200, 1000]);
		expect(
			slots[1].map((s) => [s.sourceId, s.seqIn, s.seqOut, s.trimIn])
		).toEqual([
			["a", 100, 200, 1120],
			["b", 200, 900, 120],
			["c", 1200, 2600, 120],
		]);
		expect(slots[1][0].layer).toBe(1002001);
	});
	it("selects the correct third offset control and applies the one microsecond guard only to guarded templates", () => {
		const clips = [
			clip({ id: "first", seqOut: 101 }),
			clip({ id: "end", seqIn: 200, seqOut: 1000 }),
		];
		const controls = {
			effects_adjust_background_animation: 0.1,
			effects_adjust_filter_new: 0.8,
			effects_adjust_soft: 0.6,
		};
		for (const name of ["多屏球形", "环形切换", "切牌", "3D旋转"]) {
			const effect = { ...template({ name }), controls };
			const { slots } = planMultiInput({ effect, clips });
			expect(slots[1][0].sourceId).toBe(
				["多屏球形", "环形切换"].includes(name) ? "end" : "first"
			);
			expect(slots[3][0].trimIn).toBe(
				["多屏球形", "切牌"].includes(name) ? 720 : 520
			);
		}
	});
	it("trims a partial final clip and keeps a nonempty tail at the final slider value", () => {
		const clips = [clip({ id: "v", seqOut: 10000 })];
		const effect = {
			...calendar,
			controls: {
				effects_adjust_background_animation: 0.2,
				effects_adjust_distortion: 1,
				effects_adjust_intensity: 0,
			},
		};
		const { slots, frameOrigin, hideInputs } = planMultiInput({
			effect,
			clips,
		});
		expect(slots[1][0]).toMatchObject({ trimIn: 2120, trimOut: 4620 });
		expect(slots[2][0]).toMatchObject({
			trimIn: 10119,
			trimOut: 10120,
			seqOut: 2600,
		});
		expect(frameOrigin && hideInputs).toBe(true);
	});
	it("divides source trims clip-first, freezes short slots and hides only the active main input", () => {
		const { slots, sample, frameOrigin } = planMultiInput({
			effect: cube,
			clips: [b, a, c],
		});
		expect(
			slots.flat().map((s) => [s.sourceId, s.trimIn, s.trimOut, s.mode])
		).toEqual([
			["a", 120, 720, "once"],
			["a", 720, 1320, "once"],
			["b", 120, 920, "once"],
			["c", 120, 1020, "once"],
		]);
		expect(sample({ timeUs: 1100 }).hiddenIds).toEqual(["b"]);
		expect(sample({ timeUs: 1800 }).hiddenIds).toEqual([]);
		expect(frameOrigin).toBe(true);
	});
	it("distinguishes repeating trims, source overflow and fixed video layers", () => {
		const loop = planMultiInput({
			effect: template({ name: "悬空展示" }),
			clips: [a, b, c, clip({ id: "more", seqIn: 3000, seqOut: 3100 })],
		});
		expect(loop.slots.flat().map((s) => [s.sourceId, s.mode])).toEqual([
			["a", "loop"],
			["b", "loop"],
			["c", "loop"],
		]);
		const instant = planMultiInput({
			effect: template({ name: "回忆拍立得" }),
			clips: [a],
		});
		expect(instant.slots).toHaveLength(8);
		expect(instant.overlay).toMatchObject({
			seqIn: 100,
			seqOut: 2500100,
			layer: 2002000,
			file: "images/vid_0.mp4",
		});
	});
	it("repeats the parent without hiding it and preserves the host's missing parent behavior", () => {
		for (const effect of [cube, calendar]) {
			const parent = planMultiInput({
				effect: { ...effect, parentId: "b" },
				clips: [a, b],
			});
			expect(
				parent.slots
					.flat()
					.every((s) => s.sourceId === "b" && s.mode === "original")
			).toBe(true);
			expect(parent.hideInputs).toBe(false);
			expect(parent.sample({ timeUs: 1500 }).hiddenIds).toEqual([]);
			const absent = planMultiInput({
				effect: { ...effect, parentId: "missing" },
				clips: [a],
			});
			expect(absent.slots).toHaveLength(effect === cube ? 0 : 3);
		}
	});
	it("maps speed around unity and rejects nonfinite times, duplicate IDs and malformed media", () => {
		for (const [slider, speed] of [
			[-1, 0.25],
			[0.25, 0.625],
			[0.5, 1],
			[0.75, 2.5],
			[1.3, 4],
		]) {
			const effect = { ...cube, controls: { effects_adjust_speed: slider } };
			expect(planMultiInput({ effect, clips: [a] }).speed).toBe(speed);
		}
		for (const clips of [
			[a, a],
			[{ ...a, trimIn: 1500 }],
			[{ ...a, seqIn: NaN }],
			[{ ...a, seqOut: 0 }],
		])
			expect(() => planMultiInput({ effect: cube, clips })).toThrow();
		expect(() =>
			planMultiInput({ effect: cube, clips: [a] }).sample({ timeUs: Infinity })
		).toThrow();
	});
});
