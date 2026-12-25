import { describe, expect, it } from "vitest";
import { multiStarGraph } from "../qcut-independent-effect/multi-star.js";

function fixture() {
	const ks = {
		p: { k: [0, 0] },
		a: { k: [0, 0] },
		s: { k: [100, 100] },
		o: { k: 100 },
		r: { k: 0 },
	};
	const layer = { ind: 1, ip: 0, op: 900, ks };
	const rotate = {
		nm: "rotateY",
		v: {
			k: [
				{ s: [0], t: 0 },
				{ s: [90], t: 180 },
			],
		},
	};
	const slots = Array.from({ length: 8 }, (_, j) => ({
		asset_id: "image_" + (j + 1),
	}));
	const motion = Array.from({ length: 6 }, (_, j) => {
		const ip = 180 * (j - 1),
			op = ip + 360;
		return {
			ty: 3,
			ip,
			op,
			ind: j * 9 + 2,
			ks: {
				...ks,
				p: {
					k: [
						{ t: ip, s: [500, 0] },
						{ t: op, s: [500, -4000] },
					],
				},
			},
		};
	});
	const stripe = {
		...layer,
		ks: {
			...ks,
			p: {
				k: [
					{ t: 0, s: [500, 1080] },
					{ t: 90, s: [500, 0] },
				],
			},
		},
	};
	const data = {
		w: 1000,
		h: 1000,
		fr: 30,
		op: 900,
		slots,
		layers: [layer, { ...layer, ind: 2, ef: [{ ef: [rotate] }] }],
		assets: [
			{ id: "comp_0", layers: motion },
			{ id: "comp_1", layers: [stripe] },
		],
	};
	const size = { width: 320, height: 180 };
	return {
		data,
		...size,
		effectId: "7565817836887690559",
		speed: 1,
		textures: Array.from({ length: 10 }, () => size),
		shaders: Array.from({ length: 6 }, () => Buffer.from("void main(){}")),
	};
}
describe("eight-input tunnel", () => {
	it("feeds a shared atlas to four interior faces, then crops into the output", () => {
		const graph = multiStarGraph(fixture());
		const mesh = graph.passes.find((p) => p.mesh);
		expect(mesh?.mesh).toEqual({ vertices: 16, indices: 24 });
		expect(mesh?.inputs.mask).toBe(-10);
		expect(mesh?.depthClear).toBe("transparent-replace");
		expect(
			graph.passes.flatMap((p) => (p.inputs.src < 0 ? [p.inputs.src] : []))
		).toEqual([-1, -2, -3, -4, -5, -6, -7, -8]);
		expect(graph.passes.at(-1)?.uniforms.zoom).toEqual([1, 9 / 16]);
	});
	it("seeks across row boundaries and skips the invisible scan line", () => {
		const graph = multiStarGraph(fixture());
		const angle = graph.passes.find((p) => p.mesh)?.clockSlot;
		const atlas = graph.passes.find((p) => p.inputs.s0)?.clockSlot;
		const light = graph.passes.find(
			(p) => p.enabledSlot !== undefined
		)?.enabledSlot;
		if (angle === undefined || atlas === undefined || light === undefined)
			throw new Error("Missing clocks.");
		const tick = ({ seconds, slot }: { seconds: number; slot: number }) =>
			graph
				.timing({ seconds, time: seconds, duration: 30 })
				.readFloatLE(slot * 32);
		expect(tick({ seconds: 0, slot: light })).toBe(0);
		expect(tick({ seconds: 1.5, slot: light })).toBe(1);
		expect(tick({ seconds: 3, slot: atlas })).toBe(-1000);
		expect(tick({ seconds: 6, slot: atlas })).toBe(0);
		expect(tick({ seconds: 6, slot: angle })).toBeCloseTo(0);
		expect(tick({ seconds: 0, slot: angle })).toBe(1);
	});
	it("rejects single-plane inputs and incomplete effect packs", () => {
		expect(() => multiStarGraph({ ...fixture(), textures: [] })).toThrow();
		expect(() => multiStarGraph({ ...fixture(), shaders: [] })).toThrow();
	});

	it("elides repeated taps only for a flat gradient and a transparent center", () => {
		const input = fixture();
		input.shaders[3] = Buffer.from("vec4 tap = texture2D(_p0, _p1);");
		const source = multiStarGraph(input).passes.find(
			(p) => "u_lens" in p.inputs
		)?.source;
		expect(source).toContain(
			"all(equal(_p2,vec2(0.)))&&all(equal(tap,vec4(0.)))"
		);
		expect(source).toContain("return tap;");
	});
});
