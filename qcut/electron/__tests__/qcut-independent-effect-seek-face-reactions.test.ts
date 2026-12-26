// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rotate } from "../qcut-independent-effect/face-prop-transform.js";
import { facePropShader } from "../qcut-independent-effect/face-prop-shader.js";
import {
	createFaceSide,
	heartCameraAxes,
	heartFade,
	reverseFaceTilt,
	seekFaceLayout,
	seekFaceSpeed,
} from "../qcut-independent-effect/seek-face.js";
import { FACE_REACTIONS } from "../qcut-independent-effect/seek-face-reactions.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

function reaction({ name }: { name: string }) {
	const result = FACE_REACTIONS.find((p) => p.name === name);
	if (!result) throw new Error(name);
	return result;
}

const burst = reaction({ name: "气炸了" });
const heart = reaction({ name: "心动" });
const slap = reaction({ name: "打脸" });

describe("tracked reaction layers", () => {
	it("uses separate mask passes for a hard background cut and soft foreground edges", () => {
		const shader = ({ profile }: { profile: typeof burst }) =>
			facePropShader({
				anchor: profile.rig.anchor,
				masked: profile.requiresMatte,
				material: undefined,
				weighted: false,
				sources: [0],
				lumi: false,
			});
		expect(shader({ profile: burst })).toMatch(
			/vec4\(mix\(base\.rgb,accum\.rgb,.*?,base\.a\)/
		);
		expect(shader({ profile: burst })).toContain(
			"accum.a*(1.-step(.1,texture(portrait"
		);
		expect(shader({ profile: heart })).toContain("base.a*(1.-texture(portrait");
		expect(shader({ profile: slap })).not.toContain("sampler2D portrait");
	});
	it("positions the burst in camera space regardless of the previous tilt", () => {
		const placement = ({ values }: { values: number[] }) =>
			seekFaceLayout({
				profile: burst,
				values,
				rotation: rotate,
				previous: rotate({ x: 0.2, y: 0.1 }),
			})[0];
		expect(placement({ values: [] })).toMatchObject({
			space: "camera",
			size: 1.1,
			local: undefined,
		});
		expect(placement({ values: [0, 0] }).clipY).toBeCloseTo(-4.8);
		expect(placement({ values: [1, 1] }).clipY).toBeCloseTo(7.2);
	});
	it("keeps speed separate from the size and vertical sliders", () => {
		for (const profile of [heart, slap]) {
			const speed = ({ values }: { values: number[] }) =>
				seekFaceSpeed({ profile, values });
			expect(speed({ values: [] })).toBeCloseTo(0.995);
			expect(speed({ values: [1, 0, 0] })).toBe(2);
			expect(speed({ values: [0, 1, 1] })).toBe(0.5);
		}
		const [layer] = seekFaceLayout({
			profile: heart,
			values: [0, 1, 0.25],
			rotation: rotate,
		});
		expect(layer).toMatchObject({ size: 1.5, shift: [0, -2] });
	});
	it("keeps the short-clip floor and fades before the end of a long segment", () => {
		for (const [seconds, duration, opacity] of [
			[0, 2, 0],
			[0.25, 2, 5 / 6],
			[1.75, 2, 1],
			[5.625, 6, 7 / 12],
			[5.75, 6, 1 / 6],
			[6, 6, 0],
		]) {
			expect(heartFade({ seconds, duration })).toBeCloseTo(opacity);
		}
	});
	it("keeps roll and compensates for the initial nonuniform camera scale", () => {
		const axes = rotate({ x: 0.0674502 });
		expect(heartCameraAxes({ axes, scaleY: 1 })).toBe(axes);
		const scaled = heartCameraAxes({ axes, scaleY: 1.1 });
		expect(Math.asin(scaled[2][1])).toBeCloseTo(-0.0741717, 6);
		for (const axis of scaled) expect(Math.hypot(...axis)).toBeCloseTo(1, 10);
		const previous = rotate({ z: 0.4 });
		const local = reverseFaceTilt({ previous });
		expect(local[0][1]).toBeCloseTo(Math.sin(0.4));
		expect(local[1][0]).toBeCloseTo(-Math.sin(0.4));
	});
	it("hides both planes for two ticks and mirrors them together until rewind", () => {
		const tick = createFaceSide();
		const at = ({ seconds, yaw }: { seconds: number; yaw: number }) =>
			seekFaceLayout({
				profile: slap,
				side: tick({ seconds, yaw }),
				rotation: rotate,
				values: [0.33, 1, 1],
			});
		expect(at({ seconds: 0, yaw: 1 })).toHaveLength(0);
		expect(at({ seconds: 0.1, yaw: 1 })).toHaveLength(0);
		const layers = at({ seconds: 0.2, yaw: -1 });
		expect(layers.map((layer) => layer.scale[0])).toEqual([-3, -3.8]);
		expect(layers[0].shift).toEqual([0.1, 0.5]);
		expect(layers[1].shift?.[1]).toBeCloseTo(0.075);
		expect(at({ seconds: 0.3, yaw: 1 })).toEqual(layers);
		expect(at({ seconds: 0, yaw: 1 })).toHaveLength(0);
	});
	it("holds the hand and print separately but wraps the burst and heart strips", () => {
		const frames = ({
			profile,
			seconds,
		}: {
			profile: typeof slap;
			seconds: number;
		}) =>
			profile.streams.map(({ fps, hold, strips }) =>
				streamIndex({
					seconds,
					frames: strips[0].frames,
					fps,
					hold,
					speed: seekFaceSpeed({ profile, values: [] }),
				})
			);
		expect(frames({ profile: slap, seconds: 0.25 })).toEqual([3, 4]);
		expect(frames({ profile: slap, seconds: 1.25 })).toEqual([19, 16]);
		expect(frames({ profile: slap, seconds: 20 })).toEqual([30, 16]);
		expect(frames({ profile: heart, seconds: 3.125 })).toEqual([1]);
		expect(frames({ profile: burst, seconds: 1.625 })).toEqual([1]);
	});
});
