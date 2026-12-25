// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	multiMemoryGraph,
	selectMemoryImages,
} from "../qcut-independent-effect/multi-memory.js";
import {
	aeTick,
	memoryTrack,
} from "../qcut-independent-effect/multi-memory-tracks.js";

const canvas = { width: 320, height: 180 };
const textures = Array.from({ length: 9 }, () => canvas);
const frames = Array.from({ length: 9 }, (_, index) => ({
	id: "image_" + index,
	p: "img_" + index + ".png",
}));
const album = { w: 1080, h: 1920, assets: frames };
const frame = (seconds: number) => ({
	seconds,
	time: seconds,
	duration: 111.5,
});
function instant() {
	const layer = {
		ip: 0,
		op: 75,
		ef: [
			{
				ef: [
					{ nm: "position_16_9", v: { k: [540, 960] } },
					{ nm: "scale_16_9", v: { k: 85 } },
					{ nm: "rotation_16_9", v: { k: 12 } },
				],
			},
		],
	};
	return {
		...canvas,
		speed: 2,
		effectId: "7651847893602651416",
		textures,
		data: { ...album, layers: Array.from({ length: 18 }, () => layer) },
	};
}
function search() {
	const filter = {
		ef: [
			{
				ef: [
					{
						nm: "amount",
						v: {
							k: [
								{ t: 0, s: [-8] },
								{ t: 87, s: [0] },
							],
						},
					},
				],
			},
			{
				ef: [
					{ nm: "offsetX", v: { k: 0.14 } },
					{ nm: "offsetY", v: { k: 0.02 } },
				],
			},
		],
	};
	const picture = {
		ks: { p: { k: [0, 152, 520] }, or: { k: [335, 0, 0] } },
		ef: [{ ef: [{ nm: "radius", v: { k: 50 } }] }],
	};
	const layers = [
		{ pe: { k: 1388.889 } },
		{ ks: { p: { k: [500, 702, 496] } } },
		...Array.from({ length: 9 }, () => picture),
	];
	return {
		...canvas,
		speed: 1,
		effectId: "7584420975496760639",
		textures,
		data: {
			w: 1000,
			h: 1000,
			assets: [
				{ id: "comp_0", layers: [filter] },
				{ id: "comp_1", layers },
			],
		},
	};
}
describe("memory templates", () => {
	it("loads the corresponding frame only for the instant format", () => {
		for (const [width, height, index] of [
			[1, 1, 0],
			[9, 16, 1],
			[16, 9, 2],
			[3, 4, 5],
			[235, 100, 8],
		]) {
			expect(selectMemoryImages({ data: album, width, height })).toEqual([
				"image_" + index,
			]);
		}
		expect(selectMemoryImages(search())).toEqual([]);
		expect(() =>
			selectMemoryImages({ ...canvas, data: { ...album, assets: [] } })
		).toThrow(/photo frame/);
	});
	it("interpolates angles around zero, clamps endpoints and handles ease curves", () => {
		const angle = memoryTrack({
			property: {
				k: [
					{ t: 1, s: [350] },
					{ t: 5, s: [10] },
				],
			},
			angle: true,
		});
		expect(angle(0)).toEqual([-10]);
		expect(angle(3)).toEqual([0]);
		expect(angle(7)).toEqual([10]);
		const eased = memoryTrack({
			property: {
				k: [
					{
						t: 0,
						s: [0, 10],
						o: { x: [0.5], y: [0] },
						i: { x: [0.5], y: [0] },
					},
					{ t: 4, s: [8, 2] },
				],
			},
		});
		expect(eased(2)[0]).toBeCloseTo(1);
		expect(eased(2)[1]).toBeCloseTo(9);
	});
	it("rejects malformed keys and missing photo slots", () => {
		for (const k of [
			[],
			[
				{ t: 1, s: [1] },
				{ t: 1, s: [1] },
			],
			[
				{ t: 0, s: [2] },
				{ t: 1, s: [1, 2] },
			],
			Number.NaN,
		]) {
			expect(() => memoryTrack({ property: { k } })).toThrow();
		}
		expect(() =>
			multiMemoryGraph({ ...instant(), textures: textures.slice(1) })
		).toThrow();
		expect(() =>
			multiMemoryGraph({ ...search(), textures: textures.slice(1) })
		).toThrow();
	});
	it("holds search at the last key on long clips and recomputes on seek", () => {
		const graph = multiMemoryGraph(search());
		const stage = graph.passes.find(
			(pass) => pass.vectorTracks?.[0]?.count === 9
		);
		expect(stage?.width).toBe(1778);
		expect(stage?.height).toBe(1000);
		expect(stage?.inputs.image8).toBe(-9);
		const fit = 1778 / 1000 / (320 / 180);
		expect(stage?.uniforms.trim).toEqual([fit, 1]);
		expect(graph.passes.at(-1)?.uniforms.fit).toEqual([1, fit]);
		const start = graph.timing(frame(0));
		const end = graph.timing(frame(3));
		expect(start.equals(end)).toBe(false);
		expect(graph.timing(frame(30))).toEqual(end);
		expect(graph.timing(frame(60))).toEqual(end);
		expect(graph.timing(frame(0))).toEqual(start);
	});
	it("repeats the album at tick 74 independently of the 2.5 second light clip", () => {
		expect(aeTick({ seconds: 5, speed: 2, period: 74 })).toBe(4);
		expect(aeTick({ seconds: 5, speed: 2, period: 0 })).toBe(300);
		expect(aeTick({ seconds: 148 / 30, speed: 1, period: 74 })).toBeGreaterThan(
			73.99
		);
		expect(aeTick({ seconds: 370 / 30, speed: 1, period: 74 })).toBe(0);
		expect(aeTick({ seconds: 3108 / 30, speed: 1, period: 74 })).toBe(0);
		const graph = multiMemoryGraph({
			...instant(),
			textures: [...textures, { width: 168, height: 300 }],
		});
		const overlay = graph.passes.find((pass) => pass.inputs.lights === -10);
		if (!overlay) throw new Error("Missing light layer");
		const weight = (seconds: number) =>
			graph.timing(frame(seconds)).readFloatLE(overlay.clockSlot * 32);
		expect(weight(2.49)).toBe(1);
		expect(weight(2.5)).toBe(0);
		expect(weight(5)).toBe(0);
		expect(weight(0)).toBe(1);
		expect(
			multiMemoryGraph(instant()).passes.some(
				(pass) => pass.inputs.lights === -10
			)
		).toBe(false);
	});
});
