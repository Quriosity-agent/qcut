import { describe, it, expect } from "vitest";
import { smokePlacement } from "../qcut-independent-effect/face-look-lenses.js";
import {
	lookAtlas,
	lookImages,
	lookProjection,
} from "../qcut-independent-effect/face-look-profile.js";
import { lookAssets } from "../qcut-independent-effect/face-look.js";
import { HEART_LOOK } from "../qcut-independent-effect/face-look-heart.js";
import { VAMPIRE_LOOK } from "../qcut-independent-effect/face-look-vampire.js";
import { sequenceNames } from "../qcut-independent-effect/sequence-stream.js";

describe("Tracked portrait looks", () => {
	it("uses the registered iris loop and preserves the sparse flight filenames", () => {
		expect(HEART_LOOK.streams[0]).toMatchObject({
			fps: 16,
			strips: [{ frames: 30, startIndex: 0 }],
		});
		const flight = VAMPIRE_LOOK.streams[1];
		expect(flight.hold).toBe(true);
		const names = sequenceNames({ profile: flight.strips[0] });
		expect(names).toHaveLength(28);
		expect(names.slice(17, 20)).toEqual([
			"clipname1_017.png",
			"clipname1_034.png",
			"clipname1_036.png",
		]);
		expect(names.at(-1)).toBe("clipname1_071.png");
	});
	it("does not substitute a face stencil for person matting", async () => {
		await expect(
			lookAssets({ profile: { ...VAMPIRE_LOOK, requiresMatte: false } })
		).resolves.toBeUndefined();
		await expect(
			lookAssets({ profile: { ...HEART_LOOK, streams: [] } })
		).resolves.toBeUndefined();
	});
	it("anchors smoke at the chin and interpolates toward the active cheek", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 250, y: 250 }));
		points[1].x = 100;
		points[31].x = 400;
		points[12].x = 195;
		points[20].x = 306;
		const canvas = { width: 500, height: 500 };
		const shifted = smokePlacement({
			...canvas,
			sample: { points, yaw: 0.25, pitch: 0 },
		});
		expect(shifted[0]).toBeCloseTo(278 / 500);
		expect(shifted[3]).toBeCloseTo((0.263 * 500) / 600);
		expect(
			smokePlacement({ ...canvas, sample: { points, yaw: -0.5, pitch: 0 } })[0]
		).toBeCloseTo(0.39);
		expect(smokePlacement({ ...canvas, sample: null })).toEqual([0, 0, 0, 0]);
	});
	it("only requests cameras for looks with projected layers", () => {
		expect(lookProjection({ profile: VAMPIRE_LOOK })).toBe("base");
		expect(lookProjection({ profile: { layout: "angel" } })).toBe("sprite");
		expect(lookProjection({ profile: HEART_LOOK })).toBeUndefined();
		expect(lookProjection({ profile: { layout: "gothic" } })).toBeUndefined();
	});

	it("uses measured pitch and keeps the smoke plane in pixel aspect", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 250, y: 500 }));
		points[46].y = 360;
		const canvas = { width: 540, height: 960 };
		const [x, y, u, v] = smokePlacement({
			...canvas,
			sample: { points, yaw: 0, pitch: Math.PI / 6 },
		});
		expect(x).toBeCloseTo(250 / 540);
		expect(y).toBeCloseTo((500 - (0.55 * 260) / 0.263) / 960, 8);
		expect(u).toBeCloseTo(v, 8);
		expect(() =>
			smokePlacement({ ...canvas, sample: { points, yaw: 0 } })
		).toThrow(/pose/);
		expect(() =>
			smokePlacement({ ...canvas, sample: { points, pitch: 0 } })
		).toThrow(/pose/);
	});
	it("reserves the unused contour slot without shifting the vampire iris and flight textures", () => {
		const vampire = lookImages({ profile: VAMPIRE_LOOK });
		expect(vampire[2]).toEqual({ width: 1, height: 1, index: null });
		expect(vampire.map(({ index }) => index)).toEqual([
			0,
			1,
			null,
			3,
			4,
			null,
			5,
			6,
			null,
			7,
			8,
			9,
			10,
		]);
		const heart = lookImages({ profile: HEART_LOOK });
		expect(heart[2]).toMatchObject({
			index: 2,
			width: HEART_LOOK.images[2].width,
		});
	});
	it("retains each extra image after allocating the common makeup slots", () => {
		const data = VAMPIRE_LOOK.images.map((_, i) => i);
		const packed = lookAtlas({ data, empty: -1 });
		expect(packed.slice(0, 9)).toEqual([0, 1, 2, 3, 4, -1, 5, 6, -1]);
		expect(packed.slice(9)).toEqual(data.slice(7));
		expect(() => lookAtlas({ data: [], empty: -1 })).toThrow(/cheek/);
	});
});
