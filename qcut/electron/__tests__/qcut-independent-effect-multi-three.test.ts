// @vitest-environment node
import { describe, expect, it } from "vitest";
import { multiThreeGraph } from "../qcut-independent-effect/multi-three.js";
import {
	parseThree,
	readChannel,
	sampleThree,
} from "../qcut-independent-effect/multi-three-data.js";
import {
	compositionSize,
	threeProjection,
} from "../qcut-independent-effect/multi-three-projection.js";

function fixture() {
	const fixed = ({ k }: { k: number | number[] }) => ({ a: 0, k });
	const zero = fixed({ k: 0 }),
		origin = fixed({ k: [0, 0, 0] });
	const center = fixed({ k: [100, 100, 0] });
	const axes = { rx: zero, ry: zero, rz: zero, or: origin };
	const keys = {
		a: 1,
		k: [
			{
				t: 0,
				s: [0],
				o: { x: [0.25], y: [0.25] },
				i: { x: [0.75], y: [0.75] },
			},
			{ t: 20, s: [90] },
		],
	};
	const base = { ip: 0, op: 21, ddd: 1 };
	const camera = {
		...base,
		ty: 13,
		ind: 1,
		ddd: 0,
		pe: fixed({ k: 500 }),
		ks: { ...axes, p: fixed({ k: [100, 100, -500] }) },
	};
	const driver = {
		...base,
		ty: 3,
		ind: 2,
		ks: { ...axes, p: center, a: origin, ry: keys },
	};
	const panels = Array.from({ length: 8 }, (_, i) => ({
		...base,
		ty: 2,
		ind: i + 3,
		parent: 2,
		refId: "pic" + (7 - i),
		ks: { ...axes, p: fixed({ k: [0, 0, 10 * i] }), a: center },
	}));
	const assets = panels.map((_, i) => ({ id: "pic" + i, w: 200, h: 200 }));
	const slots = assets.map(({ id }) => ({ asset_id: id }));
	const data = {
		w: 200,
		h: 200,
		fr: 20,
		ip: 0,
		op: 21,
		adaptMode: "height",
		layers: [camera, driver, ...panels],
		assets,
		slots,
	};
	const settings = {
		data,
		width: 480,
		height: 240,
		speed: 1,
		effectId: "7629238590526147865",
		textures: assets.map(() => ({ width: 480, height: 240 })),
	};
	return { settings, data, driver, panels, keys };
}
function at({ seconds }: { seconds: number }) {
	return { seconds, time: seconds, duration: 120 };
}
describe("multi-input 3D compositions", () => {
	it("keeps portrait and landscape composition extents distinct from source resolution", () => {
		const scene = parseThree({ data: fixture().data });
		expect(compositionSize({ scene, width: 1920, height: 1080 })).toEqual({
			width: 356,
			height: 200,
		});
		expect(
			compositionSize({
				scene: { ...scene, adaptMode: "min" },
				width: 1080,
				height: 1920,
			})
		).toEqual({ width: 200, height: 356 });
		expect(
			compositionSize({
				scene: { ...scene, adaptMode: "max" },
				width: 1080,
				height: 1920,
			})
		).toEqual({ width: 113, height: 200 });
	});
	it("rotates child panels about the parent and binds by asset identity", () => {
		const scene = parseThree({ data: fixture().data });
		const projection = threeProjection({
			scene,
			canvas: { width: 400, height: 200 },
			sphere: false,
			cards: false,
		});
		const planes = projection.sample({ frame: 0 });
		expect(planes.map((p) => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		expect(planes[0].top).toEqual([0, 0, 70]);
		expect(projection.origin).toEqual([200, 100, -500]);
		const halfway = projection.sample({ frame: 10 })[0];
		expect(halfway.depth).toBeCloseTo(70 * Math.SQRT1_2, 5);
		expect(halfway.u[2]).toBeCloseTo(-400 * Math.SQRT1_2, 5);
	});
	it("sorts by depth inside adjustment groups only", () => {
		const { data } = fixture();
		const scene = parseThree({ data });
		scene.layers.splice(4, 0, {
			ind: 20,
			ty: 12,
			ddd: 0,
			ip: 0,
			op: 21,
			ks: {},
		});
		const result = threeProjection({
			scene,
			canvas: { width: 400, height: 200 },
			sphere: false,
			cards: true,
		}).sample({ frame: 0 });
		expect(result.map((p) => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		const swapped = { ...scene, layers: [...scene.layers] };
		swapped.layers.splice(2, 2, ...scene.layers.slice(8, 10));
		swapped.layers.splice(8, 2, ...scene.layers.slice(2, 4));
		const order = threeProjection({
			scene: swapped,
			canvas: { width: 400, height: 200 },
			sphere: false,
			cards: true,
		}).sample({ frame: 0 });
		expect(order.map((p) => p.slot)).toEqual([0, 3, 4, 5, 6, 7, 1, 2]);
	});
	it("reuses a single panel mesh, holds a non-looping last key, and seeks backwards", () => {
		const { settings, data } = fixture();
		const graph = multiThreeGraph(settings);
		expect(graph.geometry.map((b) => b.byteLength)).toEqual([
			8 * 4 * 16,
			8 * 6 * 2,
		]);
		const end = graph.timing(at({ seconds: 1 }));
		expect(graph.timing(at({ seconds: 90.25 }))).toEqual(end);
		expect(graph.timing(at({ seconds: 0.25 }))).not.toEqual(end);
		const looping = multiThreeGraph({
			...settings,
			speed: 2,
			data: { ...data, timeAdaptMode: "loop" },
		});
		expect(looping.timing(at({ seconds: 90.125 }))).toEqual(
			graph.timing(at({ seconds: 0.25 }))
		);
		expect(() => graph.timing(at({ seconds: Number.NaN }))).toThrow();
	});
	it("uses the short orientation arc while preserving authored turns", () => {
		const { keys } = fixture();
		keys.k[0].s = [350];
		keys.k[1].s = [10];
		const property = readChannel({ value: keys });
		expect(sampleThree({ property, frame: 10, angle: true })).toBe(360);
		expect(sampleThree({ property, frame: 10 })).toBe(180);
		keys.k[1].t = keys.k[0].t;
		expect(() => readChannel({ value: keys })).toThrow();
	});
	it("rejects unknown effects, mismatched streams, dangling parents and duplicate assets", () => {
		const { settings, data, panels } = fixture();
		expect(() =>
			multiThreeGraph({ ...settings, effectId: "unknown" })
		).toThrow();
		expect(() => multiThreeGraph({ ...settings, textures: [] })).toThrow();
		expect(() => multiThreeGraph({ ...settings, speed: 0 })).toThrow();
		expect(() => multiThreeGraph({ ...settings, width: 0 })).toThrow();
		panels[0].parent = 99;
		expect(() => multiThreeGraph(settings)).toThrow();
		data.assets[1].id = data.assets[0].id;
		expect(() => parseThree({ data })).toThrow();
	});
});
