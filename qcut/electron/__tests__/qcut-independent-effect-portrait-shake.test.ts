// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { PORTRAIT_SHAKE } from "../qcut-independent-effect/portrait-shake-presets.js";
import {
	pairedShakeLandmarks,
	shakeSubject,
} from "../qcut-independent-effect/portrait-shake-subject.js";
import {
	portraitShakeGraph,
	shakeAnchor,
	shakeMotion,
} from "../qcut-independent-effect/portrait-shake.js";
import {
	requiresBodyCamera,
	requiresBodyPose,
	usesPortraitLandmarks,
} from "../qcut-independent-effect/vision-capture.js";

const size = { width: 480, height: 640 };
const center = { x: 0.5, y: 0.5 };
const face = {
	points: [
		{ x: 120, y: 160 },
		{ x: 360, y: 480 },
	],
};
const body = {
	rect: { x: 0, y: 0, width: 1, height: 1 },
	points: Array.from({ length: 18 }, (_, index) => ({
		x: index === 0 ? 0.25 : 0.5,
		y: index === 0 ? 0.5 : index === 16 ? 0.75 : 1,
		score: 1,
		valid: true,
	})),
};
const script = Buffer.from(`local AE={
 Position_0={k={{0,540,1250}},s={}},
 Position_1={k={{0,540,960}},s={}},
 Scale={k={{0,150}},s={}},
 Blur1_intensity={k={{0,16}},s={}},
 Blur1_steps={k={{0,2.25}},s={}},
 BlurR_intensity={k={{0,-8}},s={}},
 Blur2_intensity={k={{0,3}},s={}}
}`);
const values = [0.5, 1 / 3, 0.5];
const settings = {
	...size,
	values,
	script,
	shaders: Array.from({ length: 6 }, () => Buffer.from("void main(){}")),
	readFace: () => face,
	readPose: () => body,
};

describe("shake camera tracking", () => {
	it("requests compact landmarks and body tracking without a matte", () => {
		const [profile] = PORTRAIT_SHAKE;
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(requiresBodyPose({ profile })).toBe(true);
		expect(usesPortraitLandmarks({ profile })).toBe(true);
		expect(profile.requiresMatte).toBe(false);
		expect(profile.shaders).toHaveLength(6);
		expect(profile.extraControls[0].defaultValue).toBe(0.22);
	});

	it("anchors three quarters up the quantized face before using head points", () => {
		expect(shakeSubject({ ...size, face, body })).toEqual({ x: 0.5, y: 0.625 });
		expect(shakeSubject({ ...size, body })).toEqual({ x: 0.375, y: 0.625 });
		expect(shakeSubject({ ...size, face: { points: [] } })).toEqual(center);
		expect(shakeSubject({ ...size, body: { ...body, points: [] } })).toEqual(
			center
		);
	});

	it("centers two faces or two skeletons even when one face is prominent", () => {
		const pair = { x: 0.5, y: 0.55 };
		expect(
			shakeSubject({ ...size, face: { ...face, secondary: face } })
		).toEqual(pair);
		expect(
			shakeSubject({ ...size, face, body: { ...body, secondary: body } })
		).toEqual(pair);
	});

	it("retains the 226 by 224 detector plane on a slightly wide input", () => {
		expect(pairedShakeLandmarks(size)).toBe(true);
		expect(pairedShakeLandmarks({ width: 640, height: 640 })).toBe(true);
		const canvas = { width: 648, height: 640 };
		expect(pairedShakeLandmarks(canvas)).toBe(false);
		const anchor = shakeSubject({
			...canvas,
			face: {
				points: [
					{ x: 299, y: 144 },
					{ x: 506, y: 353 },
				],
			},
		});
		expect(anchor.x).toBeCloseTo(140 / 226, 6);
		expect(anchor.y).toBeCloseTo((224 - 50 - 73 / 4) / 224, 6);
	});
});

describe("shake push timing", () => {
	it("applies the same catalog defaults to omitted and explicit controls", () => {
		const [profile] = PORTRAIT_SHAKE;
		const sample = ({ values }: { values: (number | undefined)[] }) =>
			shakeMotion({ script, values, locate: () => center })({
				seconds: 0.5,
				aspect: 4 / 3,
			});
		const expected = sample({
			values: [
				profile.defaultValue,
				profile.secondaryDefault,
				profile.extraControls[0].defaultValue,
			],
		});
		expect(sample({ values: [] })).toEqual(expected);
		expect(sample({ values: [0.5, undefined] })).toEqual(expected);
		expect(expected.transform[0]).toBeCloseTo(1.6 / 1.22, 6);
	});

	it("holds one target per push and resets on a backward seek", () => {
		let x = 0.25;
		const locate = vi.fn(() => ({ x, y: 0.5 }));
		const at = shakeAnchor({ locate });
		expect(at({ elapsed: 0.25 })).toEqual(center);
		expect(locate).not.toHaveBeenCalled();
		expect(at({ elapsed: 12 / 30 }).x).toBeCloseTo(0.375, 6);
		x = 0.75;
		expect(at({ elapsed: 16 / 30 }).x).toBe(0.25);
		expect(at({ elapsed: 20 / 30 }).x).toBe(0.5);
		expect(at({ elapsed: 0 })).toEqual(center);
		expect(at({ elapsed: 16 / 30 }).x).toBe(0.75);
		expect(locate).toHaveBeenCalledTimes(3);
	});

	it("inherits an unsampled beat and eases back to center across a loop", () => {
		let x = 0.25;
		const at = shakeAnchor({ locate: () => ({ x, y: 0.5 }) });
		expect(at({ elapsed: 15 / 30 }).x).toBe(0.25);
		x = 0.75;
		expect(at({ elapsed: 28 / 30 }).x).toBeCloseTo(0.5, 6);
		expect(at({ elapsed: 92 / 30 }).x).toBeCloseTo(0.625, 6);
		expect(at({ elapsed: 3.2 })).toEqual(center);
	});

	it("limits motion to the expanded crop and preserves fractional blur steps", () => {
		const at = shakeMotion({
			script,
			values,
			locate: () => ({ x: 0.3, y: 0.8 }),
		});
		const start = at({ seconds: 0, aspect: 4 / 3 });
		expect(start.transform[0]).toBeCloseTo(1.6 / 1.5, 6);
		expect(start.transform[1]).toBeCloseTo(1.8 / 1.5, 6);
		expect(start.direction).toEqual([2.25, 10]);
		expect(start.radial).toEqual([-8]);
		const pushed = at({ seconds: 0.5, aspect: 4 / 3 });
		expect(pushed.transform[2]).toBeCloseTo(-0.2, 6);
		expect(pushed.transform[3]).toBeCloseTo(1 / 15, 6);
	});

	it("disables both blur passes at zero strength and size", () => {
		const at = shakeMotion({
			script,
			values: [0, 0, 0],
			locate: () => face.points[0],
		});
		const frame = at({ seconds: 1, aspect: 1 });
		expect(frame.direction).toEqual([2.25, 0]);
		expect(frame.radial[0]).toBeCloseTo(0);
		expect(frame.transform.slice(0, 2)).toEqual([1.6, 1.8]);
	});
});

describe("shake camera graph", () => {
	it("runs both blurs at expanded resolution before cropping and compositing", () => {
		const readFace = vi.fn(settings.readFace);
		const graph = portraitShakeGraph({ ...settings, readFace, width: 648 });
		expect(readFace).not.toHaveBeenCalled();
		graph.update({ seconds: 0.5 });
		expect(readFace).toHaveBeenCalledOnce();
		expect(graph.passes).toHaveLength(5);
		for (const pass of graph.passes.slice(0, 3))
			expect(pass).toMatchObject({ width: 1036, height: 1152 });
		expect(graph.passes[1].inputs).toEqual({ u_InputTexture: 1 });
		expect(graph.passes[2].inputs).toEqual({ u_InputTex: 2 });
		expect(graph.passes[3].uniforms.u_expand).toEqual([1.6, 1.8]);
		expect(graph.passes[4].inputs).toEqual({ original: 0, rendered: 4 });
	});

	it("rejects incomplete materials, missing trackers, invalid controls and dimensions", () => {
		expect(() => portraitShakeGraph({ ...settings, shaders: [] })).toThrow(
			/Incomplete/
		);
		expect(() =>
			portraitShakeGraph({ ...settings, readPose: undefined })
		).toThrow(/trackers/);
		for (const value of [-1, NaN, Infinity, 1.1])
			expect(() =>
				portraitShakeGraph({ ...settings, values: [value] })
			).toThrow(RangeError);
		expect(() => portraitShakeGraph({ ...settings, height: 0 })).toThrow(
			RangeError
		);
	});
});
