import { describe, expect, it } from "vitest";
import {
	cameraLayout,
	cameraMotion,
	magnification,
} from "../qcut-independent-effect/face-zoom.js";

function tracks() {
	const channels = [
		["14-trs#position#vector", "540,960"],
		["14-trs#p0_position#vector", "560,980"],
		["14-trs#scale#vector", "200"],
		["65-trs-blend#opacity#number", "76"],
		["65-trs-blend#rotation#number", "15"],
		["75-trs-blend#opacity#number", "76"],
	];
	const body = channels
		.map(
			([key, v]) => `["LumiLayer_${key}"]={{{0,0,1,1},{0,3},{{${v}},{${v}}}}}`
		)
		.join(",");
	return Buffer.from(`local ae_keyframes={${body}}`);
}

describe("zoom camera", () => {
	it("keeps the last nose position until a backwards seek", () => {
		const run = cameraMotion({
			width: 180,
			height: 240,
			animation: tracks(),
			values: [0, 0, 1, 0.5, 0.5],
		});
		const start = run({ duration: 4, seconds: 0 });
		const sample = {
			points: Array.from({ length: 45 }, (_, i) => ({
				x: i === 44 ? 45 : 90,
				y: 120,
			})),
		};
		const tracked = run({ duration: 4, seconds: 1, sample });
		expect(tracked.scene.x).toBeGreaterThan(start.scene.x);
		expect(tracked.scene.y).toBeCloseTo(start.scene.y, 8);
		expect(run({ duration: 4, seconds: 2 }).scene).toEqual(tracked.scene);
		expect(run({ duration: 4, seconds: 0 }).scene).toEqual(start.scene);
	});
	it("preserves shake at zero magnification and fades controls before the end", () => {
		const run = cameraMotion({
			width: 180,
			height: 240,
			animation: tracks(),
			values: [1, 0.5, 0, 0, 0],
		});
		const at = run({ duration: 7.5, seconds: 7 });
		expect(at.scene.scale).toBe(1);
		expect(at.scene.x).toBeCloseTo(0.5 + 10 / 1080, 8);
		expect(at.scene.y).toBeCloseTo(0.5 - 10 / 1920, 8);
		expect(at.fade).toBeCloseTo(5 / 6);
		expect(run({ duration: 2.5, seconds: 2.25 }).fade).toBeCloseTo(11 / 12);
		expect(run({ duration: 2.5, seconds: 0 }).opacity).toBe(0);
	});
	it("keeps the 1080-unit horizontal authoring basis in portrait and landscape", () => {
		for (const width of [1080, 1920]) {
			const run = cameraMotion({
				width,
				height: width === 1080 ? 1920 : 1080,
				animation: tracks(),
				values: [1, 1, 0, 0, 0],
			});
			expect(run({ duration: 7, seconds: 1 }).scene.x).toBeCloseTo(
				0.5 + 20 / 1080,
				8
			);
		}
	});
	it("uses the aspect-specific stop and wheel positions", () => {
		expect(cameraLayout({ ratio: 9 / 16 }).scale).toBe(0.23);
		expect(cameraLayout({ ratio: 3 / 4 }).stop).toBe(688);
		expect(cameraLayout({ ratio: 4 / 3 }).wheelScale).toBe(0.95);
		expect(cameraLayout({ ratio: 16 / 9 }).wheelY).toBe(1277);
	});
	it("shows tenths along the nonlinear dial", () => {
		expect(
			[42, 15, -12.65, -28.88, -48].map((angle) => magnification({ angle }))
		).toEqual([5, 10, 20, 30, 49]);
	});
});
