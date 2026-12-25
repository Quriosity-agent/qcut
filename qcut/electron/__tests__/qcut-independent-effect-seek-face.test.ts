// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rotate } from "../qcut-independent-effect/face-prop-transform.js";
import {
	createFaceSide,
	seekFaceLayout,
	seekFaceFrames,
	seekFaceSpeed,
} from "../qcut-independent-effect/seek-face.js";
import { SEEK_FACE_PROFILES } from "../qcut-independent-effect/seek-face-presets.js";
import { FACE_INTERACTIONS } from "../qcut-independent-effect/seek-face-interactions.js";
import {
	createFaceClock,
	faceSpriteIndices,
} from "../qcut-independent-effect/lumi-face-motion.js";
import { LUMI_FACE_PROFILES } from "../qcut-independent-effect/lumi-face-presets.js";

const profiles = [...SEEK_FACE_PROFILES, ...FACE_INTERACTIONS];
function find({ name }: { name: string }) {
	const result = profiles.find((p) => p.name === name);
	if (!result) throw new Error(name);
	return result;
}
describe("Seek face capture", () => {
	it.each(
		profiles
	)("pins textures for every projected layer in $name", (profile) => {
		const side = { visible: true, mirrored: false, previous: false };
		for (const value of [0, 0.5, 1]) {
			const layers = seekFaceLayout({
				profile,
				values: [value, value, value],
				side,
				rotation: rotate,
			});
			expect(layers).toHaveLength(profile.streams.length);
			for (const [index, layer] of layers.entries()) {
				expect(layer.size ?? 1).toBeGreaterThan(0);
				expect(layer.offset.every(Number.isFinite)).toBe(true);
				const stream = profile.streams[index];
				expect(stream.strips[0].sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(stream.fps).toBeGreaterThan(0);
			}
		}
	});
	it("cancels previous YXZ pitch and yaw independently of the screen roll", () => {
		const profile = find({ name: "轻金属" });
		const previous = rotate({ x: 0.3, y: -0.5, z: 0.4 });
		const [p] = seekFaceLayout({
			profile,
			values: [1, 0.33, 0.75],
			rotation: rotate,
			previous,
		});
		expect(p.size).toBe(3.75);
		expect(p.clipY).toBe(3);
		expect(p.local?.[0][1]).toBeCloseTo(0, 7);
		expect(p.local?.[0][2]).toBeCloseTo(
			previous[2][0] / Math.hypot(previous[2][0], previous[2][2]),
			7
		);
		expect(p.local?.[1][2]).toBeCloseTo(
			previous[2][1] * (p.local?.[0][0] ?? 0),
			7
		);
	});
	it("keeps full size for a static halo with no control", () => {
		const [layer] = seekFaceLayout({
			profile: find({ name: "天使环" }),
			values: [0],
			rotation: rotate,
		});
		expect(layer).toMatchObject({ size: 1, clipY: 3.3 });
	});
	it("locks hat facing on tick three, with a one tick rotation lag and a reset on rewind", () => {
		const sample = createFaceSide();
		const profile = find({ name: "圣诞帽" });
		expect(sample({ seconds: 0, yaw: 1 }).visible).toBe(false);
		expect(sample({ seconds: 0.1, yaw: -1 }).visible).toBe(false);
		const side = sample({ seconds: 0.2, yaw: 1 });
		expect(side).toEqual({ visible: true, mirrored: false, previous: true });
		const [hat] = seekFaceLayout({
			profile,
			values: [],
			side,
			rotation: rotate,
		});
		expect(hat.local?.[0][1]).toBeCloseTo(Math.sin((0.5 * Math.PI) / 180), 6);
		expect(sample({ seconds: 0.3, yaw: -1 })).toEqual({
			visible: true,
			mirrored: false,
			previous: false,
		});
		expect(sample({ seconds: 0 }).visible).toBe(false);
	});
	it("selects each package's speed slider and loop interval", () => {
		const profile = find({ name: "X" });
		expect(seekFaceSpeed({ profile, values: [0.8, 0.9, 0] })).toBe(0.5);
		expect(
			seekFaceSpeed({ profile: find({ name: "大眼睛" }), values: [1, 0] })
		).toBe(0);
		expect(
			[0, 43, 44, 72, 73].map(
				(frame) =>
					seekFaceFrames({ profile, seconds: frame / 16, speed: 1 })?.[0]
			)
		).toEqual([0, 43, 15, 43, 15]);
	});
	it("leaves the clip decoder cold when the face is missing across a wrap", () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.name === "头发着火");
		if (!profile) throw new Error("Expected tracked clip");
		const tick = createFaceClock();
		for (const seconds of [2.9, 3.1, 5.9, 6.1]) {
			expect(tick({ profile, seconds, captured: false })).toEqual(
				faceSpriteIndices({ profile, seconds })
			);
		}
		expect(tick({ profile, seconds: 6.5 })).toEqual(
			faceSpriteIndices({ profile, seconds: 6.5 })
		);
		tick({ profile, seconds: 8.8 });
		expect(tick({ profile, seconds: 9 })[0]).toBe(
			faceSpriteIndices({ profile, seconds: 9 })[0] + 1
		);
		expect(tick({ profile, seconds: 1, captured: false })).toEqual(
			faceSpriteIndices({ profile, seconds: 1 })
		);
	});
	it("respects the 25fps initial seek threshold and fractional source ticks", () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.name === "头发着火");
		if (!profile) throw new Error("Expected a 25 fps source");
		const frames = [25, 26, 38, 52, 53, 54, 59, 60, 65, 66, 71, 72];
		expect(
			frames.map(
				(frame) => createFaceClock()({ profile, seconds: frame / 25 })[0]
			)
		).toEqual([24, 26, 38, 52, 52, 54, 58, 60, 64, 66, 71, 72]);
		const clock = createFaceClock();
		clock({ profile, seconds: 0, captured: false });
		expect(clock({ profile, seconds: 1.5, captured: true })).toEqual([38]);
		expect(clock({ profile, seconds: 1, captured: true })).toEqual([24]);
	});
	it("keeps the pre-roll subtraction before flooring the cross animation time", () => {
		const profile = find({ name: "X" });
		const frames = (speed: number) =>
			Array.from(
				{ length: 8 },
				(_, i) => seekFaceFrames({ profile, seconds: i / 4, speed })?.[0]
			);
		expect(frames(0.5)).toEqual([0, 2, 3, 6, 8, 10, 12, 14]);
		expect(frames(2)).toEqual([0, 8, 15, 24, 32, 40, 19, 27]);
	});
	it("compares the new PTS against the last visible capture after disappearance", () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.name === "头发着火");
		if (!profile) throw new Error("Expected a tracked clip");
		const tick = createFaceClock();
		const at = ({
			frame,
			captured = true,
		}: {
			frame: number;
			captured?: boolean;
		}) => tick({ profile, seconds: frame / 25, captured })[0];
		expect(at({ frame: 12 })).toBe(11);
		at({ frame: 24, captured: false });
		expect(at({ frame: 38 })).toBe(38);
		expect(at({ frame: 39 })).toBe(39);
		expect(at({ frame: 65 })).toBe(64);
		expect(at({ frame: 66 })).toBe(65);
		expect(at({ frame: 75 })).toBe(1);
	});
});
