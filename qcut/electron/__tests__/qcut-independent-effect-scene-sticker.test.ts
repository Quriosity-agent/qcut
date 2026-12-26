import { describe, expect, it } from "vitest";
import { SCENE_STICKERS } from "../qcut-independent-effect/scene-sticker-presets.js";
import {
	sceneStickerFrames,
	sceneStickerLayout,
	type SceneStickerProfile,
} from "../qcut-independent-effect/scene-sticker-layout.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { scenePlanes } from "../qcut-independent-effect/scene-sticker.js";

function preset({ layout }: { layout: SceneStickerProfile["layout"] }) {
	const item = SCENE_STICKERS.find((p) => p.layout === layout);
	if (!item) throw new Error("Missing scene profile.");
	return item;
}
const canvas = { width: 1080, height: 1920 };
const sample = {
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -42],
	points: Array.from({ length: 106 }, () => ({ x: 0, y: 0 })),
};
describe("face-attached scenes", () => {
	it("holds both words and restarts only the authored foreground interval", () => {
		const bitter = preset({ layout: "bitter" });
		const sweet = preset({ layout: "sweet" });
		expect(sceneStickerFrames({ profile: bitter, seconds: 0 })).toEqual([
			0, 0, 0, 0,
		]);
		expect(sceneStickerFrames({ profile: bitter, seconds: 4.8125 })).toEqual([
			11, 11, 11, 77,
		]);
		expect(sceneStickerFrames({ profile: bitter, seconds: 4.875 })).toEqual([
			11, 11, 11, 31,
		]);
		expect(sceneStickerFrames({ profile: sweet, seconds: 4.875 })).toEqual([
			17, 15, 15, 78,
		]);
		expect(sceneStickerFrames({ profile: sweet, seconds: 4.9375 })).toEqual([
			17, 15, 15, 0,
		]);
		expect(() =>
			sceneStickerFrames({ profile: sweet, seconds: Number.NaN })
		).toThrow();
	});
	it("keeps screen decorations active on face loss and reprojects the ears on reacquisition", () => {
		const profile = preset({ layout: "bunny" });
		const view = sceneStickerLayout({ profile, ...canvas, values: [] });
		const start = view.project({ sample });
		const missing = view.project({ sample: null });
		expect(view.count).toBe(6);
		expect(missing.slice(0, 9)).toEqual(Array(9).fill(0));
		expect(missing.slice(9)).toEqual(start.slice(9));
		expect(start[0]).toBeCloseTo(9 / (32 * 16), 6);
		expect(view.project({ sample })).toEqual(start);
		expect(view.project({ sample: { points: sample.points } })).toEqual(
			missing
		);
	});
	it.each([
		[1080, 1920, -1.839],
		[480, 640, -2.989],
		[640, 640, -4.126],
		[640, 480, -5.465],
		[1920, 1080, -7.249],
	])("chooses the authored screen layout at %dx%d", (width, height, anchor) => {
		const profile = preset({ layout: "bunny" });
		const rows = sceneStickerLayout({
			width,
			height,
			profile,
			values: [1, 0],
		}).project({ sample: null });
		expect(-rows[11] / rows[9]).toBeCloseTo(
			(anchor * Math.sqrt(3) * height) / width / 10,
			5
		);
		const expanded = sceneStickerLayout({
			width,
			height,
			profile,
			values: [1, 1],
		}).project({ sample: null });
		expect(expanded[9]).toBeLessThan(rows[9]);
		expect(expanded.slice(-9)).toEqual(rows.slice(-9));
	});
	it("moves the paired letters symmetrically without shifting the third attachment", () => {
		const profile = preset({ layout: "bitter" });
		const pose = ({ fraction }: { fraction: number }) =>
			sceneStickerLayout({
				profile,
				...canvas,
				values: [0.5, fraction, 0.5],
			}).project({ sample });
		const left = pose({ fraction: 0.5 });
		const right = pose({ fraction: 1 });
		expect(left[2]).toBeCloseTo(-left[11], 6);
		expect(right[2]).toBeLessThan(left[2]);
		expect(right.slice(18)).toEqual(left.slice(18));
		expect(left[5]).toBeCloseTo(-0.5 / 39, 6);
	});
	it("rejects incomplete stacks and invalid projective data before draw", () => {
		const profile = preset({ layout: "sweet" });
		expect(() =>
			sceneStickerLayout({
				...canvas,
				profile: { ...profile, streams: [] },
				values: [],
			})
		).toThrow(/stream count/);
		const graph = layerGraph(canvas);
		const pass = scenePlanes({ graph, count: 1, images: 1 });
		expect(() => pass.update({ planes: [] })).toThrow();
		expect(() => pass.update({ planes: Array(9).fill(Number.NaN) })).toThrow();
	});
});
