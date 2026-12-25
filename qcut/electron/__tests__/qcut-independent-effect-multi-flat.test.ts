import { describe, expect, it } from "vitest";
import { multiFlatGraph } from "../qcut-independent-effect/multi-flat.js";
import {
	sample,
	transform,
} from "../qcut-independent-effect/multi-flat-track.js";

const pose = {
	p: { k: [0, 0] },
	a: { k: [0, 0] },
	s: { k: [100, 100] },
	o: { k: [100] },
	r: { k: [0] },
};
const still = { ind: 1, ip: 0, op: 90, ks: pose };
const slot = { width: 320, height: 180 };
function calendar() {
	const slots = Array.from({ length: 6 }, (_, i) => ({
		asset_id: "image_" + i,
	}));
	const layers = slots.map((_, i) => ({
		...still,
		ind: i + 1,
		ef: [
			{
				ef: [
					{
						nm: "inFoldPosition",
						v: {
							k: [
								{ t: 0, s: [1080, 540] },
								{ t: 90, s: [0, 540] },
							],
						},
					},
				],
			},
		],
	}));
	return {
		...slot,
		speed: 1,
		effectId: "7584010507246488838",
		textures: slots.map(() => slot),
		shaders: [Buffer.from("void main(){}")],
		data: { w: 1080, h: 1080, fr: 30, op: 90, assets: [], layers, slots },
	};
}
describe("flat multi-input compositions", () => {
	it("uses the cubic temporal curve and holds the first and last keys", () => {
		const value = {
			k: [
				{
					s: [10, 0],
					t: 10,
					o: { x: [1 / 3], y: [0] },
					i: { x: [2 / 3], y: [1] },
				},
				{ s: [90, 32], t: 30 },
			],
		};
		expect(sample({ value, frame: 0 })).toEqual([10, 0]);
		const [x, y] = sample({ value, frame: 15 });
		expect(x).toBeCloseTo(22.5, 4);
		expect(y).toBeCloseTo(5, 4);
		expect(sample({ value, frame: 31 })).toEqual([90, 32]);
	});
	it("counter-rotates a parented photo around the expanded canvas center", () => {
		const parent = {
			...still,
			ks: { ...pose, o: { k: [0] }, p: { k: [540, 540] }, r: { k: [90] } },
		};
		const photo = {
			...still,
			ind: 2,
			parent: 1,
			ks: { ...pose, p: { k: [20, 0] }, r: { k: [-90] }, a: { k: [540, 540] } },
		};
		const m = transform({
			layer: photo,
			layers: [parent, photo],
			frame: 0,
			dx: 420,
		});
		expect(m.x).toBeCloseTo(0);
		expect(m.y).toBeCloseTo(20);
		expect(m.a).toBeCloseTo(1);
		expect(m.opacity).toBe(1);
	});
	it("schedules all six page inputs back to front at the adapted internal resolution", () => {
		const graph = multiFlatGraph(calendar());
		expect(
			graph.passes.flatMap((p) => Object.values(p.inputs).filter((n) => n < 0))
		).toEqual([-6, -5, -4, -3, -2, -1]);
		const pages = graph.passes.filter((p) => "u_frontTex" in p.inputs);
		expect(pages).toHaveLength(5);
		expect(pages[0]).toMatchObject({ width: 1920, height: 1080 });
		const tick = (seconds: number) =>
			graph
				.timing({ seconds, duration: 5, time: seconds })
				.readFloatLE(32 * pages[0].clockSlot);
		expect(tick(0)).toBeCloseTo(1);
		expect(tick(1.5)).toBeCloseTo(0);
		expect(tick(4)).toBeCloseTo(tick(3));
		expect(tick(1.5)).toBeCloseTo(0);
	});
	it("rejects absent frames, missing shaders, invalid canvases and unrelated packages", () => {
		for (const change of [
			{ textures: [] },
			{ shaders: [] },
			{ width: 0 },
			{ speed: NaN },
			{ effectId: "unknown" },
		]) {
			expect(() => multiFlatGraph({ ...calendar(), ...change })).toThrow();
		}
	});

	it("gates completed and unopened page passes and reactivates them on a seek", () => {
		const input = calendar();
		for (const layer of input.data.layers) {
			layer.ef[0].ef[0].v.k = [
				{ t: 10, s: [1111, 540] },
				{ t: 70, s: [-235, 540] },
			];
		}
		const graph = multiFlatGraph(input);
		const page = graph.passes.find((p) => "u_frontTex" in p.inputs);
		if (!page) throw new Error("Missing page.");
		const front = graph.passes[page.inputs.u_frontTex - 1];
		const enabled = ({ seconds }: { seconds: number }) => {
			const buf = graph.timing({ seconds, time: seconds, duration: 5 });
			return [front, page].map((p) =>
				p.enabledSlot === undefined ? null : buf.readFloatLE(32 * p.enabledSlot)
			);
		};
		expect(enabled({ seconds: 0 })).toEqual([1, 0]);
		expect(enabled({ seconds: 1 })).toEqual([1, 1]);
		expect(enabled({ seconds: 3 })).toEqual([0, 0]);
		expect(enabled({ seconds: 1 })).toEqual([1, 1]);
	});
	it("binds exact-size orbit textures directly and retains resizing for expanded canvases", () => {
		const score = calendar();
		const slots = Array.from({ length: 7 }, (_, i) => ({
			asset_id: "image_" + i,
		}));
		const layers = Array.from({ length: 16 }, (_, i) => ({
			...still,
			ind: i + 2,
			refId: "comp_" + (i % 7),
			ef: [
				{
					ef: [
						{ nm: "radius", v: { k: 20 } },
						{ nm: "fadeType", v: { k: 1 } },
					],
				},
			],
		}));
		const orbit = ({ width, height }: { width: number; height: number }) =>
			multiFlatGraph({
				...score,
				width,
				height,
				textures: slots.map(() => ({ width, height })),
				effectId: "7603629365913586980",
				data: { ...score.data, w: 1920, layers, slots },
			});
		const refs = ({ width, height }: { width: number; height: number }) =>
			orbit({ width, height }).passes.filter(
				(p) => p.inputs.u_inputTexture < 0
			);
		expect(refs({ width: 1920, height: 1080 })).toHaveLength(8);
		expect(refs({ width: 1080, height: 1920 })).toHaveLength(0);
	});
});
