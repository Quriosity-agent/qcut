// @vitest-environment node
import { stoneMaterial } from "../qcut-independent-effect/face-stone.js";
import { rotateYXZ } from "../qcut-independent-effect/face-rotation.js";
import { ripplePose } from "../qcut-independent-effect/face-ripple.js";
import { mouthPlane } from "../qcut-independent-effect/landmark-sprite.js";
import { shadowClock } from "../qcut-independent-effect/face-shadow.js";
import { describe, expect, it } from "vitest";
import {
	negativeFrame,
	negativeMaterial,
} from "../qcut-independent-effect/face-negative.js";
import {
	counterRotation,
	spiritClock,
	spiritMaterial,
} from "../qcut-independent-effect/face-spirit.js";
import { PANEL_PROFILES } from "../qcut-independent-effect/face-panel-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
const pose = {
	points: Array.from({ length: 106 }, () => ({ x: 240, y: 320 })),
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -16],
};
describe("face projected panels", () => {
	it("shares the portrait matte and restores both projection passes after a missed face", () => {
		const profile = PANEL_PROFILES.find((p) => p.layout === "stone");
		if (!profile) throw new Error("Missing stone profile.");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		expect(profile.streams.map((s) => s.fps)).toEqual([24, 24, 24]);
		const keys = [
			"LumiAnimSeqLoadAndCrop_11703-effect0#seqTime#number",
			"LumiAnimSeqFace_106-effect0#seqTime#number",
			"LumiAnimSeqFace_105-effect0#seqTime#number",
			"LumiLayer_11705-trs#position#vector",
			"LumiDirectionalBlurs_101-effect0#blurIntensity#number",
		];
		const table = keys
			.map((name) => `["${name}"]={{{0,0,1,1},{0,3},{{0},{3}},{6417},{1}}}`)
			.join(",");
		const graph = layerGraph(canvas);
		const update = stoneMaterial({
			...canvas,
			graph,
			shaders: Array.from({ length: 6 }, () => Buffer.from("void main(){}")),
			controls: [0.5, 0.5],
			animation: Buffer.from("local ae_keyframes={" + table + "}"),
		});
		for (const frame of [213, 426, 2982]) {
			expect(update({ seconds: frame / 24, sample: pose })).toEqual([0, 0, 0]);
			expect(update({ seconds: (frame - 1) / 24, sample: pose })).toEqual([
				70, 70, 70,
			]);
		}
		const draw = (sample: typeof pose | null) => {
			const indices = update({ seconds: 1, sample });
			expect(indices).toEqual([24, 24, 24]);
			return graph.timing({ seconds: 1, duration: 3, time: 1 });
		};
		const withFace = draw(pose);
		expect(draw(null).equals(withFace)).toBe(false);
		expect(draw(pose).equals(withFace)).toBe(true);
		expect(graph.passes.filter((p) => p.inputs.u_mask === -4)).toHaveLength(2);
		expect(
			graph.passes.filter((p) => p.uniforms.u_hasMatte === 1)
		).toHaveLength(2);
		expect(graph.geometry).toHaveLength(4);
	});

	it("uses a detector-space lip pivot even without camera calibration", () => {
		const points = pose.points.map((p) => ({ ...p }));
		points[0] = { x: 120, y: 120 };
		points[32] = { x: 360, y: 120 };
		const control = [0.5, 0.5, 0.8];
		const project = ({ controls = control }: { controls?: number[] } = {}) =>
			mouthPlane({ ...canvas, sample: { points }, controls });
		const first = project();
		expect(first).toHaveLength(9);
		expect(first.every(Number.isFinite)).toBe(true);
		points[102] = { x: 288, y: 320 };
		expect(project()).not.toEqual(first);
		expect(project({ controls: [1, 0, 1] })).not.toEqual(project());
		expect(mouthPlane({ ...canvas, sample: null, controls: control })).toEqual(
			Array(9).fill(0)
		);
		expect(() =>
			mouthPlane({ ...canvas, sample: { points: [] }, controls: control })
		).toThrow();
	});
	it("keeps the roll-only ripple clear when the face disappears", () => {
		expect(ripplePose({ ...canvas, sample: null }).slice(2, 4)).toEqual([0, 0]);
		const [x, y, rx, ry, c, s] = ripplePose({ ...canvas, sample: pose });
		expect(x).toBeCloseTo(0);
		expect(y).toBeCloseTo(0.041667, 5);
		expect(rx / ry).toBeCloseTo(5);
		expect([c, s]).toEqual([1, 0]);
	});
	it("keeps shadow flashing at output cadence independently of the texture clock", () => {
		const frameRate = 24;
		expect(shadowClock({ seconds: 0, frameRate })).toEqual({
			fade: 0,
			index: 0,
		});
		const values = Array.from({ length: 7 }, (_, i) =>
			shadowClock({ seconds: i / frameRate, frameRate })
		);
		expect(values.map((v) => v.index)).toEqual([0, 0, 1, 2, 2, 3, 0]);
		expect(values[1].fade).toBeCloseTo(0.500003636, 6);
		expect(shadowClock({ seconds: 2.5, frameRate: 4 }).fade).toBeCloseTo(1);
	});
	it("inverts the composed YXZ rotation by negating each channel without reversing the order", () => {
		const angles = { x: 0.13, y: -0.26, z: 0.41 };
		const result = counterRotation({ axes: rotateYXZ(angles) });
		const expected = rotateYXZ({ x: -0.13, y: 0.26, z: -0.41 }).flat();
		for (const [i, value] of result.flat().entries())
			expect(value).toBeCloseTo(expected[i], 6);
	});
	it("keeps same-name negative effects distinct and retains different lookup sizes", () => {
		const negative = PANEL_PROFILES.find((p) => p.layout === "negative");
		expect(negative?.effectId).toBe("7399498016597593384");
		expect(negative?.images.map((p) => p.height)).toEqual([650, 700, 700, 700]);
		expect(negative?.streams).toHaveLength(0);
	});
	it("seeks the color lookup with preroll and moves the placement without it", () => {
		expect(negativeFrame({ seconds: 0, speed: 0.33 })).toEqual({
			pose: 0,
			lookup: 3,
		});
		expect(negativeFrame({ seconds: 1 / 24, speed: 0.33 })).toEqual({
			pose: 0,
			lookup: 0,
		});
		expect(negativeFrame({ seconds: 0.5, speed: 1 })).toEqual({
			pose: 3,
			lookup: 0,
		});
		expect(negativeFrame({ seconds: 0.5, speed: 0 }).pose).toBe(1);
		expect(() => negativeFrame({ seconds: NaN, speed: 1 })).toThrow();
	});
	it("clears the last negative projection on loss", () => {
		const graph = layerGraph(canvas);
		const update = negativeMaterial({
			...canvas,
			graph,
			controls: [0.4, 0.33],
		});
		const timing = () => graph.timing({ seconds: 0, time: 0, duration: 2 });
		const empty = timing();
		update({ seconds: 0, sample: pose });
		expect(timing()).not.toEqual(empty);
		update({ seconds: 0, sample: null });
		expect(timing()).toEqual(empty);
	});
	it("uses the small portrait matte and holds the transparent last frame", () => {
		const spirit = PANEL_PROFILES.find((p) => p.layout === "spirit");
		if (!spirit) throw new Error("Missing spirit panel.");
		expect(matteOptions({ profile: spirit })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(spiritClock({ seconds: 8 / 24, speed: 0.33 }).index).toBe(9);
		expect(spiritClock({ seconds: 1.75, speed: 0.33 })).toEqual({
			index: 29,
			shift: 1,
		});
		expect(spiritClock({ seconds: 0.25, speed: 0.33 }).shift).toBeCloseTo(
			0.00426953658,
			7
		);
		expect(spiritClock({ seconds: 1.33, speed: 0.33 }).shift).toBeLessThan(1);
		expect(spiritClock({ seconds: 1.33, speed: 1 }).shift).toBe(1);
	});
	it("counter-rotates the previous camera in the scene's Euler order", () => {
		const basis = counterRotation({
			axes: [
				[0, 1, 0],
				[-1, 0, 0],
				[0, 0, 1],
			],
		});
		expect(basis[0][1]).toBeCloseTo(-1);
		expect(basis[1][0]).toBeCloseTo(1);
		expect(basis[2][2]).toBeCloseTo(1);
	});
	it("advances the two layers together while allowing silhouette-only frames", () => {
		const graph = layerGraph(canvas);
		const update = spiritMaterial({
			...canvas,
			graph,
			controls: [0.33, 0.6, 1],
			shaders: Array(4).fill(Buffer.from("void main(){}")),
		});
		expect(update({ sample: pose, seconds: 0 })).toEqual([0, 0]);
		expect(update({ sample: { points: [] }, seconds: 0.5 })).toEqual([14, 14]);
		expect(graph.passes.map((pass) => pass.inputs)).toEqual([
			{ leftGhost: -1, rightGhost: -2 },
			{ inputTexture: 0, mattingTexture: -3 },
			{ inputTexture: 0, soulTexture: 2, ghostTexture: 1 },
		]);
	});
});
