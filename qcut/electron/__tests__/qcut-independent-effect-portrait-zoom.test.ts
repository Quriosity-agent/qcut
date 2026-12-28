// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	zoomAnchor,
	zoomMotion,
} from "../qcut-independent-effect/portrait-zoom-motion.js";
import { PORTRAIT_ZOOM } from "../qcut-independent-effect/portrait-zoom-presets.js";
import { portraitZoomGraph } from "../qcut-independent-effect/portrait-zoom.js";
import { skeletonHead } from "../qcut-independent-effect/portrait-subject.js";

const canvas = { width: 480, height: 640 };
const channels = {
	position0: [706, 1294],
	position1a: [100, 100],
	position1b: [100, 100],
	scale1a: [150],
	scale1b: [120],
	light: [70],
	gsBlur0: [3.9],
	gsBlur1: [2],
	rBlur0: [1],
	rBlur1: [5],
	fov0: [10],
	fov1: [-20],
	bulge0: [-10],
	bulge1: [10],
};
const tracks = Object.entries(channels).map(
	([name, values]) =>
		`["${name}"]={{{0,0,1,1},{0,60},{{${values.join(",")}},{${values.join(",")}}},{6417},{2}}}`
);
const script = Buffer.from(`local AE = {${tracks.join(",")}}`);
const readPose = () => ({
	rect: { x: 0, y: 0, width: 1, height: 1 },
	points: Array.from({ length: 18 }, (_, i) => ({
		x: i === 0 ? 0.25 : i === 16 ? 0.5 : 1,
		y: i === 0 ? 0.5 : 0.75,
		score: 0,
		valid: false,
	})),
});
describe("dual-channel portrait zoom", () => {
	it("keeps the package controls and matte inputs in rendering order", () => {
		expect([PORTRAIT_ZOOM.slider, PORTRAIT_ZOOM.secondarySlider]).toEqual([
			"effects_adjust_intensity",
			"effects_adjust_speed",
		]);
		expect(PORTRAIT_ZOOM.images).toHaveLength(2);
		expect(PORTRAIT_ZOOM.shaders).toHaveLength(12);
		expect(() =>
			portraitZoomGraph({
				...canvas,
				script,
				values: [],
				shaders: [],
				readPose,
				readFace: () => null,
			})
		).toThrow(/dual-camera/);
	});
	it("uses the truncated compact face bounds before the skeleton", () => {
		const readFace = () => ({
			points: [
				{ x: 132, y: 144 },
				{ x: 338, y: 354 },
			],
		});
		const anchor = zoomAnchor({ ...canvas, readFace, readPose });
		expect(anchor.x).toBeCloseTo(82 / 168, 6);
		expect(anchor.y).toBeCloseTo(1 - 86.5 / 224, 6);
	});
	it("selects the interior ears and nose even when the keypoint flag is clear", () => {
		expect(skeletonHead({ body: readPose() })).toEqual({ x: 0.375, y: 0.625 });
		expect(zoomAnchor({ ...canvas, readPose })).toEqual({ x: 0.375, y: 0.625 });
		expect(zoomAnchor({ ...canvas, readPose: () => null })).toEqual({
			x: 0.5,
			y: 0.75,
		});
	});
	it("locks the subject before the push, reacquires on rewind and clamps the crop", () => {
		let moving = false;
		const motion = zoomMotion({
			...canvas,
			values: [0.7, 1],
			script,
			readPose: () => (moving ? null : readPose()),
		});
		const before = motion.frame({ seconds: 0.7 });
		expect(before.layers[0].transform).toEqual([756, 1008, 1.5]);
		expect(before.layers[0].height[0]).toBeCloseTo(-0.15);
		expect(before.layers[1].height[0]).toBeCloseTo(0.15);
		expect(before.layers[0].blur).toEqual([3]);
		expect(before.layers[1].blur).toEqual([2]);
		moving = true;
		const after = motion.frame({ seconds: 0.85 });
		expect(after.layers[0].transform).toEqual([958.5, 738, 1.5]);
		expect(after.layers[1].transform).toEqual([864, 864, 1.2]);
		expect(motion.frame({ seconds: 9 })).toEqual(after);
		motion.frame({ seconds: 0 });
		expect(motion.frame({ seconds: 0.9 }).layers[0].transform).toEqual([
			756, 648, 1.5,
		]);
	});
	it("evaluates a cold seek and scales speed independently of lens intensity", () => {
		const make = ({ speed }: { speed: number }) =>
			zoomMotion({ ...canvas, script, readPose, values: [0, speed] }).frame({
				seconds: 1,
			});
		expect(make({ speed: 0 }).layers[0].transform).toEqual([756, 1008, 1.5]);
		const zoom = make({ speed: 1 });
		expect(zoom.layers[0].transform).toEqual([958.5, 738, 1.5]);
		expect(Math.abs(zoom.layers[0].lens[0])).toBe(0);
		expect(Math.abs(zoom.layers[1].height[0])).toBe(0);
		expect(zoom.light[0]).toBeCloseTo(0.7);
	});
});
