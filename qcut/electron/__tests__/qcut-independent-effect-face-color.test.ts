// @vitest-environment node
import { describe, expect, it } from "vitest";
import { faceSpriteTime } from "../qcut-independent-effect/face-prop.js";
import {
	rotate,
	projectFaceProps,
} from "../qcut-independent-effect/face-prop-transform.js";
import {
	multiFaceEnabled,
	secondaryFaceProfile,
} from "../qcut-independent-effect/multi-face.js";
import { FACE_COLOR_PRESETS } from "../qcut-independent-effect/seek-face-color-presets.js";
import {
	seekFaceLayout,
	seekFaceSpeed,
} from "../qcut-independent-effect/seek-face.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";
import { facePropShader } from "../qcut-independent-effect/face-prop-shader.js";

function preset({ name }: { name: string }) {
	const found = FACE_COLOR_PRESETS.find((p) => p.name === name);
	if (!found) throw new Error(name);
	return found;
}

const text = preset({ name: "潮流入侵" });
const rider = preset({ name: "恶灵骑士" });
const mark = preset({ name: "恶魔印记" });
const band = preset({ name: "视线遮挡" });
const light = preset({ name: "弥散流光" });

describe("projected color sprites", () => {
	it("advances the hue strips using the observed tick at whole and fractional frame boundaries", () => {
		function sequence({
			frameRate,
			frames,
		}: {
			frameRate: number;
			frames: number;
		}) {
			const stream = rider.streams[0];
			return Array.from({ length: frames }, (_, index) =>
				streamIndex({
					...stream,
					frames: stream.strips[0].frames,
					seconds: faceSpriteTime({
						anchor: rider.rig.anchor,
						seconds: index / frameRate,
						frameRate,
					}),
				})
			);
		}
		expect(sequence({ frameRate: 4, frames: 10 })).toEqual([
			0, 8, 12, 16, 20, 24, 28, 31, 31, 31,
		]);
		expect(sequence({ frameRate: 24, frames: 10 })).toEqual([
			0, 1, 1, 2, 3, 3, 4, 5, 5, 6,
		]);
		expect(sequence({ frameRate: 11, frames: 12 })).toEqual([
			0, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17,
		]);
		expect(
			faceSpriteTime({ anchor: text.rig.anchor, seconds: 1, frameRate: 4 })
		).toBe(1);
		expect(() =>
			faceSpriteTime({ anchor: mark.rig.anchor, seconds: 1, frameRate: 0 })
		).toThrow();
	});
	it("uses authored plane extents independently of atlas aspect", () => {
		const pose = projectFaceProps({
			profile: rider,
			values: [1],
			camera: { axes: rotate({}), origin: [0, 0, -16] },
			width: 480,
			height: 640,
		});
		expect(pose[0].rows[0]).toBeCloseTo(1 / ((32 / 9) * 10.5), 6);
		expect(pose[0].rows[4]).toBeCloseTo(1 / ((8 / 3) * 12.6), 6);
		expect(pose[0].rows[5]).toBeCloseTo(-5.25 / 12.6 / 16, 6);
		const [top] = seekFaceLayout({
			profile: mark,
			values: [],
			rotation: rotate,
		});
		expect(top).toMatchObject({ offset: [0, 4, 0], size: 3.5 });
	});
	it("tracks the second luminous strip with its own tilt while the solid strip stays on one face", () => {
		const second = secondaryFaceProfile({ profile: light });
		if (!second) throw new Error("missing second bar");
		expect(multiFaceEnabled(band)).toBe(false);
		expect(secondaryFaceProfile({ profile: band })).toBeUndefined();
		const place = ({ profile }: { profile: typeof light }) =>
			seekFaceLayout({ profile, values: [0, 1, 1, 0.5], rotation: rotate })[0];
		const primary = place({ profile: light });
		const next = place({ profile: second });
		expect(primary.offset[1]).toBeCloseTo(-0.444);
		expect(primary.local).toBeUndefined();
		expect(next.local?.[2][1]).toBeCloseTo(0.23958, 4);
		expect(next.offset[0]).toBeCloseTo(0.132);
		expect(next.offset[2]).toBeCloseTo(-1.349159);
		expect(secondaryFaceProfile({ profile: light })?.rig).toEqual(second.rig);
	});
	it("advances only the letter strip and holds the shadow and ramps", () => {
		expect(text.streams.map((s) => s.strips[0].frames)).toEqual([20, 1, 1, 1]);
		expect(seekFaceSpeed({ profile: text, values: [0.1, 1] })).toBe(2);
		const [dark, letters] = seekFaceLayout({
			profile: text,
			rotation: rotate,
			values: [1, 0.33, 0.5, 0.5],
		});
		expect(dark.size).toBe(3.75);
		expect(letters.size).toBe(dark.size);
		expect(dark.clipY).toBeCloseTo(4.416);
		expect(letters.clipY).toBeCloseTo(4.616);
		expect(dark.local).toEqual(letters.local);
		const shader = facePropShader({
			anchor: text.rig.anchor,
			masked: false,
			material: undefined,
			weighted: false,
			lumi: false,
			sources: [1, 0],
		});
		expect(shader).toContain("drawSprite(tex1,0");
		expect(shader.indexOf("drawSprite(tex1,0")).toBeLessThan(
			shader.indexOf("drawSprite(tex0,4")
		);
		expect(shader).toContain("uniform sampler2D tex2,tex3");
		expect(shader).toContain("row==0?top.a:top.a*top.a");
	});
});
