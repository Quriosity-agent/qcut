// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createCubeProjection } from "../qcut-independent-effect/cube-projection.js";

import { cubeGraph } from "../qcut-independent-effect/cube-stream.js";
function fixture() {
	const fixed = <T>({ k }: { k: T }) => ({ a: 0, k });
	const zero = fixed({ k: 0 });
	const origin = fixed({ k: [0, 0, 0] });
	const axes = { rx: zero, ry: zero, rz: zero, or: origin };
	const center = fixed({ k: [100, 100, 0] });
	const key = ({ s }: { s: number[] }) => ({
		t: 0,
		s,
		o: { x: s.map(() => 1 / 3), y: s.map(() => 0) },
		i: { x: s.map(() => 2 / 3), y: s.map(() => 1) },
	});
	const camera = {
		ty: 13,
		pe: fixed({ k: 400 }),
		ks: { ...axes, p: fixed({ k: [100, 100, -400] }), a: center },
	};
	const rig = {
		ty: 3,
		ind: 1,
		ks: {
			...axes,
			p: fixed({ k: [100, 100, 200] }),
			a: origin,
			rx: { a: 1, k: [key({ s: [0] }), { t: 10, s: [90] }] },
			s: {
				a: 1,
				k: [key({ s: [100, 100, 100] }), { t: 10, s: [150, 100, 100] }],
			},
		},
	};
	const faces = [1, 0, 3, 2].map((slot, i) => ({
		ty: 0,
		ind: 2 + i,
		parent: 1,
		nm: "MainInput" + slot,
		ks: {
			...axes,
			s: fixed({ k: [100, -100, 100] }),
			p: origin,
			a: fixed({ k: [100, 100, -100] }),
			rx: fixed({ k: 180 - slot * 90 }),
		},
	}));
	const data = {
		w: 200,
		h: 200,
		fr: 10,
		ip: 0,
		op: 21,
		slots: [1, 0, 3, 2].map((i) => ({
			type: "img",
			asset_id: "asset-" + i,
			layers_id: [["r." + faces[i].ind + ".1"]],
		})),
		timeAdaptMode: "loop",
		adaptMode: "height",
		layers: [camera, rig, ...faces],
	};
	return { data, faces, rig };
}
const screen = { width: 1920, height: 1080 };
describe("four-face cube projection", () => {
	it("sorts by depth independently of file order and keeps the common edge continuous", () => {
		const sample = createCubeProjection(fixture());
		const faces = sample({ ...screen, seconds: 0 });
		expect(faces.map((f) => f.slot).sort()).toEqual([0, 1, 2, 3]);
		expect(faces[0].slot).toBe(2);
		expect(faces[3].slot).toBe(0);
		const front = faces[3];
		expect(front.depth).toBeCloseTo(500, 6);
		expect(front.corners[0].x).toBeCloseTo(0.1, 6);
		expect(front.corners[0].y).toBeCloseTo(0.1, 6);
		expect(front.corners[2].x).toBeCloseTo(0.9, 6);
		expect(front.corners[2].y).toBeCloseTo(0.9, 6);
		const pair = sample({ ...screen, seconds: 0.5 });
		const incoming = pair.find((f) => f.slot === 1);
		const outgoing = pair.find((f) => f.slot === 0);
		if (!incoming || !outgoing) throw new Error("Missing adjacent faces.");
		expect(incoming.corners[3].x).toBeCloseTo(outgoing.corners[0].x, 6);
		expect(incoming.corners[3].y).toBeCloseTo(outgoing.corners[0].y, 6);
		expect(incoming.corners[3].depth).toBeCloseTo(outgoing.corners[0].depth, 6);
	});
	it("uses fractional frames, mapped speed, a one-tick loop overlap and independent axis scales", () => {
		const sample = createCubeProjection(fixture());
		const at = (seconds: number) => sample({ ...screen, seconds });
		expect(at(0.25)).toEqual(sample({ ...screen, seconds: 1, speed: 0.25 }));
		expect(at(0.25)[3].depth).toBeCloseTo(
			600 - 100 * Math.cos((90 * 0.15625 * Math.PI) / 180),
			4
		);
		expect(at(2.25)).toEqual(at(0.25));
		expect(at(1)[3].slot).toBe(1);
		expect(at(1)[3].corners[0].x).toBeCloseTo(-0.1, 6);
		expect(at(1)[3].corners[0].y).toBeCloseTo(0.1, 6);
		expect(at(1)).toEqual(sample({ width: 1080, height: 1920, seconds: 1 }));
	});
	it("uses the physical texture order when layer names are swapped", () => {
		const input = fixture();
		input.data.slots.reverse();
		const sample = createCubeProjection(input);
		expect(sample({ ...screen, seconds: 0 })[3].slot).toBe(3);
		input.data.slots[0].layers_id = [["r.999.1"]];
		expect(() => createCubeProjection(input)).toThrow(/hierarchy/);
	});
	it("rejects inconsistent layers, non-monotonic keys, invalid samples and camera crossings", () => {
		const duplicate = fixture();
		duplicate.faces[0].nm = duplicate.faces[1].nm;
		expect(() => createCubeProjection(duplicate)).toThrow(/hierarchy/);
		const invalid = fixture();
		invalid.rig.ks.rx.k[1].t = 0;
		expect(() => createCubeProjection(invalid)).toThrow(/key/);
		const sample = createCubeProjection(fixture());
		expect(() => sample({ ...screen, seconds: Number.NaN })).toThrow(/sample/);
		expect(() => sample({ ...screen, seconds: 0, speed: 0 })).toThrow(/sample/);
		const crossing = fixture();
		crossing.rig.ks.p.k[2] = -350;
		expect(() =>
			createCubeProjection(crossing)({ ...screen, seconds: 0 })
		).toThrow(/camera/);
	});
});

describe("cube frame stream", () => {
	const textures = Array.from({ length: 4 }, () => ({
		width: 640,
		height: 480,
	}));
	it("resamples all four inputs, paints in depth order, then composites over the original", () => {
		const settings = { data: fixture().data, ...screen, textures, speed: 1 };
		const graph = cubeGraph(settings);
		expect(graph.passes).toHaveLength(9);
		for (const [index, pass] of graph.passes.slice(0, 4).entries()) {
			expect(pass).toMatchObject({
				width: 1280,
				height: 720,
				inputs: { image: -1 - index },
				uniforms: { span: [0.75, 1] },
			});
		}
		expect(graph.passes.slice(4, 8).map((p) => p.inputs.under)).toEqual([
			0, 5, 6, 7,
		]);
		expect(graph.passes[8].inputs).toEqual({ base: 0, overlay: 8 });
		const at = ({ seconds }: { seconds: number }) =>
			graph.timing({ seconds, time: seconds, duration: 2 });
		const start = at({ seconds: 0 });
		const turned = at({ seconds: 1 });
		expect(start.readFloatLE(7 * 32 + 24)).toBe(0);
		expect(turned.readFloatLE(7 * 32 + 24)).toBe(1);
		expect(at({ seconds: 0 })).toEqual(start);
	});
	it("rejects oversized surfaces, incomplete input counts and invalid rates", () => {
		const settings = { data: fixture().data, ...screen, textures, speed: 1 };
		for (const changes of [
			{ textures: textures.slice(0, 3) },
			{ speed: NaN },
			{ height: 0 },
			{ width: 4097 },
			{ width: 4096, height: 8 },
		]) {
			expect(() => cubeGraph({ ...settings, ...changes })).toThrow();
		}
	});
});
