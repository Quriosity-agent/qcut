import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	petalEmitter,
	petalWindow,
} from "../qcut-independent-effect/petal-emitter.js";
import {
	petalOrigins,
	petalClock,
} from "../qcut-independent-effect/portrait-petals.js";
import { PETALS } from "../qcut-independent-effect/portrait-petals-preset.js";

const keys = [
	"LumiLayer_236-trs-blend#opacity",
	...[236, 220, 214].map(
		(id) => `LumiAnimSeqLoadAndCrop_${id}-effect0#seqTime`
	),
];
const script = Buffer.from(
	"local ae_keyframes={" +
		keys
			.map((key, index) => {
				const start = index === 3 ? 1.7 : 0;
				const range = index === 0 ? "{100},{100}" : "{0},{3}";
				return `["${key}#number"]={{{0,0,1,1},{${start},${3 + start}},{${range}}}}`;
			})
			.join(",") +
		"}"
);

describe("portrait petal burst", () => {
	it("turns the velocity without gravity and blends the premultiplied atlas once", () => {
		const size = { width: 1080, height: 1920 };
		const graph = layerGraph(size);
		const { history } = petalEmitter({
			graph,
			...size,
			number: 1,
			frameRate: 24,
			background: 0,
			shaders: Array.from({ length: 19 }, () => Buffer.from("void main(){}")),
		});
		const update = graph.passes[history[0].source - 1];
		expect(update.uniforms.turbulence).toBe(0.3);
		expect(update.uniforms.gravity ?? 0).toBe(0);
		const sprites = graph.passes.find((pass) => pass.mesh?.instances);
		expect(sprites?.depthClear).toBe("particles-premultiplied");
		expect(sprites?.inputs.qState).toBe(history[0].source);
		expect(sprites?.inputs.kiraTex).toBe(-2);
	});
	it("emits only the second update and preserves state on repeated draws", () => {
		const { advance, rows } = petalWindow({ number: 1, frameRate: 24 });
		expect(advance({ seconds: 0, change: 0 })[0]).toBe(0);
		const first = advance({ seconds: 1 / 24, change: 2 });
		expect(first[0]).toBe(1);
		expect(first[1]).toBeCloseTo(2.17428114e-5, 10);
		expect(first[2]).toBeCloseTo(823.99969, 4);
		expect(first[3]).toBeCloseTo(1071.99939, 4);
		expect(advance({ seconds: 1 / 24, change: 1 })).toEqual(first);
		const next = advance({ seconds: 2 / 24, change: 2 });
		expect(next[2]).toBeCloseTo(1279.99963, 3);
		expect(next[3]).toBeCloseTo(1488, 3);
		expect(rows * 150).toBeGreaterThan(2368);
		expect(rows).toBeLessThan(20);
	});
	it("keeps a 4fps burst alive while its sprites age and clears on seek", () => {
		const { advance } = petalWindow({ number: 1, frameRate: 4 });
		advance({ seconds: 0, change: 0 });
		expect(advance({ seconds: 0.25, change: 2 }).slice(2)).toEqual([624, 672]);
		expect(advance({ seconds: 0.5, change: 2 }).slice(2)).toEqual([672, 672]);
		for (let frame = 3; frame < 28; frame++)
			expect(advance({ seconds: frame / 4, change: 2 })[0]).toBe(1);
		expect(advance({ seconds: 7, change: 2 })[0]).toBe(0);
		expect(advance({ seconds: 0, change: 0 })[0]).toBe(0);
		expect(advance({ seconds: 0.25, change: 2 }).slice(2)).toEqual([624, 672]);
	});
	it("does not start another burst after seeking into the middle of the composition", () => {
		const { advance } = petalWindow({ number: 1, frameRate: 30 });
		advance({ seconds: 1.5, change: 0 });
		expect(advance({ seconds: 1.5 + 1 / 30, change: 2 })[0]).toBe(0);
	});
	it("scales the window quadratically and rejects invalid counts", () => {
		const { advance } = petalWindow({ number: 0.5, frameRate: 4 });
		advance({ seconds: 0, change: 0 });
		expect(advance({ seconds: 0.25, change: 2 }).slice(2)).toEqual([156, 168]);
		expect(() => petalWindow({ number: -1, frameRate: 4 })).toThrow();
		expect(() => petalWindow({ number: 1, frameRate: 0 })).toThrow();
	});
	it("positions two distinct anchors over the first segmented subject and mirrors the near layer", () => {
		const mask = {
			width: 128,
			height: 176,
			orientation: "top-left" as const,
			bytes: new Uint8Array(128 * 176),
		};
		const [head, torso, near] = petalOrigins({
			mask: {
				...mask,
				subjectBounds: { left: 1, top: 9, right: 127, bottom: 176 },
			},
		});
		expect(head.x).toBe(0.5);
		expect(head.scale).toBeCloseTo(1.62779689, 6);
		expect(torso.scale).toBeCloseTo(1.32674849, 6);
		expect(near.scaleX).toBe(-1);
		expect(petalOrigins({ mask })[0].x).toBeCloseTo(791 / 1422);
	});
	it("selects the near layer only inside its speed-adjusted window, then fades out", () => {
		const sample = petalClock({ script, speed: 1 });
		expect(sample({ seconds: 0, duration: 3 }).indices).toEqual([0, 0, 0]);
		expect(sample({ seconds: 0.6, duration: 3 }).alpha).toEqual([1, 1, 0]);
		const near = sample({ seconds: 1, duration: 3 });
		expect(near.alpha).toEqual([1, 1, 1]);
		expect(near.indices).toEqual([60, 60, 9]);
		expect(sample({ seconds: 2, duration: 3 }).alpha[2]).toBe(0);
		expect(sample({ seconds: 3, duration: 3 }).alpha).toEqual([0, 0, 0]);
		expect(PETALS.streams.map((s) => s.strips[0].frames)).toEqual([
			104, 93, 43,
		]);
	});
});
