// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rotate } from "../qcut-independent-effect/face-prop-transform.js";
import {
	seekFaceFrames,
	seekFaceLayout,
} from "../qcut-independent-effect/seek-face.js";
import { FACE_COMPOSITIONS } from "../qcut-independent-effect/seek-face-compositions.js";

describe("tracked compositions", () => {
	it.each(
		FACE_COMPOSITIONS.filter((p) => p.rig.anchor === "graded")
	)("keeps $name grade independent of the sprite placement", (profile) => {
		const layout = (values: number[]) =>
			seekFaceLayout({ profile, values, rotation: rotate });
		expect(layout([0, 0, 0])).toEqual(layout([0, 1, 0]));
		expect(layout([0, 1, 0])).toMatchObject([{ size: 0.5, clipY: -2.64 }]);
		expect(layout([1, 0, 1])[0].clipY).toBeCloseTo(9.36);
		expect(profile.streams[1].strips[0]).toMatchObject({
			singleFile: true,
			width: 512,
			height: 512,
		});
	});
	const storm = FACE_COMPOSITIONS.find((p) => p.rig.anchor === "storm");
	if (!storm) throw new Error("Missing paired sequence");
	it("loops both planes after the ten-frame intro using the scene clock", () => {
		const at = ({ seconds }: { seconds: number }) =>
			seekFaceFrames({ profile: storm, seconds, speed: 1 });
		expect(at({ seconds: 0 })).toEqual([0, 0]);
		expect(at({ seconds: 1.39 })).toEqual([41, 41]);
		expect(at({ seconds: 1.41 })).toEqual([10, 10]);
		expect(at({ seconds: 2.47 })).toEqual([10, 10]);
		expect(at({ seconds: 0.1 })).toEqual([2, 2]);
	});
	it("weights only the background and separates vertical scale pivots", () => {
		const [back, front] = seekFaceLayout({
			profile: storm,
			values: [1, 1, 0.2],
			rotation: rotate,
		});
		expect(back.opacity).toBe(0.2);
		expect(back.shift?.[1]).toBeCloseTo(2.025);
		expect(front.shift?.[1]).toBeCloseTo(1.6);
		expect(front.opacity).toBeUndefined();
	});
});
