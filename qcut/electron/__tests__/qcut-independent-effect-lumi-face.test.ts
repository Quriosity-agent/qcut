// @vitest-environment node
import { describe, it, expect } from "vitest";
import { drawMagnifier } from "../qcut-independent-effect/face-magnifier.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { LUMI_FACE_PROFILES } from "../qcut-independent-effect/lumi-face-presets.js";
import {
	createFaceClock,
	faceSpriteIndices,
} from "../qcut-independent-effect/lumi-face-motion.js";
import { projectFaceProps } from "../qcut-independent-effect/face-prop-transform.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

import { faceLayerKeyframes } from "../qcut-independent-effect/lumi-face-keyframes.js";
function lookup({ name }: { name: string }) {
	const profile = LUMI_FACE_PROFILES.find((item) => item.name === name);
	if (!profile) throw new Error("Missing face preset");
	return profile;
}
function project({ name, values = [] }: { name: string; values?: number[] }) {
	return projectFaceProps({
		width: 1080,
		height: 1920,
		profile: lookup({ name }),
		values,
		camera: {
			axes: [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
			],
			origin: [0, 0, -20],
		},
	});
}
describe("Lumi face capture", () => {
	it.each(
		LUMI_FACE_PROFILES
	)("keeps $name projections finite at the authored limits", (profile) => {
		const { name, sprites, streams } = profile;
		const controls = effectControls({ profile });
		expect(new Set(controls.map((control) => control.key)).size).toBe(
			controls.length
		);
		expect(sprites.length).toBeGreaterThan(0);
		expect(sprites.length).toBeLessThanOrEqual(4);
		expect(new Set(sprites.map((s) => s.source))).toEqual(
			new Set(profile.clip ? [0] : streams.map((_, index) => index))
		);
		for (const key of ["defaultValue", "minimum", "maximum"] as const) {
			const planes = project({
				name,
				values: controls.map((control) => control[key]),
			});
			if (key === "defaultValue") expect(planes).toEqual(project({ name }));
			expect(planes).toHaveLength(sprites.length);
			for (const plane of planes) {
				expect(plane.rows).toHaveLength(9);
				expect(plane.rows.every(Number.isFinite)).toBe(true);
			}
		}
	});
	it("rasterizes both zoom planes before resampling and clears the mask on loss", () => {
		const name = "圆圈放大镜";
		const lens = lookup({ name }).magnifier;
		if (!lens) throw new Error("Missing lens");
		let planes = project({ name });
		expect(Float32Array.from(planes[0].rows)).toEqual(
			Float32Array.from(planes[1].rows)
		);
		const larger = project({ name, values: [1, 0.5, 0.5] });
		expect(planes[0].rows[0] / larger[0].rows[0]).toBeCloseTo(14.26 / 7.96, 5);
		const graph = layerGraph({ width: 1080, height: 1920 });
		drawMagnifier({
			graph,
			inputs: { baseImage: 0, tex0: -1, tex1: -2 },
			planes: () => planes,
			lens,
		});
		expect(graph.passes.map((p) => p.inputs)).toEqual([
			{ plate: -1 },
			{ plate: -2 },
			{ original: 0, mask: 1, ring: 2 },
		]);
		const clock = () => graph.timing({ duration: 3, seconds: 0.5, time: 0.5 });
		const active = clock();
		expect(active.readFloatLE(64)).toBeCloseTo(-12 / 1080, 6);
		expect(active.readFloatLE(68)).toBeCloseTo(-52 / 1920, 6);
		expect(active.readFloatLE(72)).toBeCloseTo(1.258, 6);
		expect(active.readFloatLE(96)).toBeCloseTo(planes[0].rows[0], 6);
		planes = [];
		expect(clock().subarray(96)).toEqual(Buffer.alloc(72));
	});

	it("keeps the whisker plane fixed while resizing the ear planes", () => {
		const name = "老鼠人";
		const neutral = project({ name });
		const larger = project({ name, values: [1, 0.5, 0.5, 0.55] });
		expect(neutral).toHaveLength(3);
		expect(larger[0].rows).not.toEqual(neutral[0].rows);
		expect(larger[1].rows).not.toEqual(neutral[1].rows);
		expect(larger[2]).toEqual(neutral[2]);
		expect(
			project({ name, values: [0.5, 0] }).every((p) => p.opacity === 0)
		).toBe(true);
	});
	it("keeps the hat and mouth visible when the deformation control is off", () => {
		const name = "搞怪小明";
		expect(project({ name, values: [0, 0.5] })).toEqual(project({ name }));
	});
	it("retains the neutral mask capture offset and preserves horizontal and vertical controls", () => {
		const name = "川剧脸谱";
		const [neutral] = project({ name });
		expect(neutral.rows[2]).toBeCloseTo(-1 / (45 * 3 * 19), 9);
		expect(neutral.rows[5]).toBe(0);
		const [moved] = project({ name, values: [0.5, 1, 1] });
		expect(moved.rows[2]).toBeLessThan(0);
		expect(moved.rows[5]).toBeGreaterThan(0);
		expect(project({ name, values: [0] })[0].rows).toEqual(Array(9).fill(0));
		expect(project({ name: "圣诞帽", values: [0.5, 0] })[0].opacity).toBe(0);
	});
	it("uses nearest frames and the authored speed and loop endpoints", () => {
		const indices = ({ name, speed }: { name: string; speed?: number }) =>
			Array.from(
				{ length: 8 },
				(_, i) =>
					faceSpriteIndices({
						profile: lookup({ name }),
						seconds: i / 4,
						speed,
					})[0]
			);
		expect(indices({ name: "喵喵框" })).toEqual([0, 8, 15, 22, 30, 38, 45, 52]);
		expect(indices({ name: "喵喵框", speed: 1 })).toEqual([
			0, 15, 30, 45, 60, 75, 1, 16,
		]);
		expect(indices({ name: "一脸问号" })).toEqual([0, 3, 6, 8, 11, 14, 17, 20]);
		expect(indices({ name: "一脸问号", speed: 0 })).toEqual([
			0, 1, 2, 3, 4, 5, 6, 7,
		]);
		expect(indices({ name: "圣诞帽" })).toEqual(Array(8).fill(0));
	});
	it("keeps split alpha decoders local to the clip and resets on a backwards seek", () => {
		const profile = lookup({ name: "雪花光环" });
		const clock = createFaceClock();
		const at = (seconds: number) => clock({ profile, seconds })[0];
		expect([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(at)).toEqual([
			0, 5, 11, 18, 24, 30, 36, 6, 12,
		]);
		expect(at(2)).toBe(12);
		expect(at(0.25)).toBe(5);
		expect(createFaceClock()({ profile, seconds: 2 })).toEqual([11]);
	});
	it("waits for a decoded wrap even when the authored video is shorter than one sampling step", () => {
		const profile = lookup({ name: "福气光环" });
		const clock = createFaceClock();
		expect(
			Array.from({ length: 6 }, (_, i) => clock({ profile, seconds: i / 2 })[0])
		).toEqual([0, 1, 4, 6, 0, 3]);
	});
	it("rounds video presentation times to microseconds before composition wrapping", () => {
		const profile = lookup({ name: "乌云惊雷" });
		const clock = createFaceClock();
		expect(
			[88, 89, 90, 91].map((i) => clock({ profile, seconds: i / 30 })[0])
		).toEqual([87, 0, 1, 2]);
	});
	it("evaluates the animated ear pivot and the bounce before looping", () => {
		const ear = faceLayerKeyframes({
			animation: "message",
			seconds: 0.25,
			layer: 1,
			size: 1.768953,
		});
		expect(ear.opacity).toBeCloseTo(0.07845725, 6);
		expect(ear.size).toBeCloseTo(1.02291167, 6);
		expect(
			faceLayerKeyframes({
				animation: "message",
				seconds: 0.25,
				layer: 0,
				size: 1,
			}).opacity
		).toBe(0);
		expect(
			faceLayerKeyframes({
				animation: "bounce",
				seconds: 0.25,
				layer: 0,
				size: 1.6,
			}).size
		).toBeCloseTo(1.42861153, 6);
		const profile = lookup({ name: "嘿嘿" });
		expect(faceSpriteIndices({ profile, seconds: 2.97 })).toEqual([0, 0]);
	});
	it("rejects invalid frame requests", () => {
		const profile = lookup({ name: "双马尾" });
		for (const seconds of [-1, NaN, Infinity, Number.MAX_VALUE]) {
			expect(() => faceSpriteIndices({ profile, seconds })).toThrow();
		}
		expect(() =>
			faceSpriteIndices({ profile, seconds: 1, speed: 1.1 })
		).toThrow();
	});
});

describe("NPC face sequence timing", () => {
	it.each([
		{ fps: 4, first: 0, expected: [0, 8, 15, 22, 30, 7, 14, 21] },
		{ fps: 4, first: 10, expected: [13, 20, 1, 8, 16] },
		{ fps: 24, first: 69, expected: [24, 26, 27, 1, 2] },
		{ fps: 30, first: 87, expected: [25, 26, 0, 1, 2] },
	])("wraps the composition separately from the 31 source images at $fps fps from frame $first", ({
		fps,
		first,
		expected,
	}) => {
		const profile = lookup({ name: "NPC" });
		const indices = expected.map(
			(_, i) => faceSpriteIndices({ profile, seconds: (first + i) / fps })[0]
		);
		expect(indices).toEqual(expected);
	});
});
