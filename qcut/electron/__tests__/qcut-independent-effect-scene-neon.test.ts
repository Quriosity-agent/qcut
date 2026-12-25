// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	neonAberration,
	neonGraph,
	neonMotion,
} from "../qcut-independent-effect/scene-neon.js";

function plan({ speed = 0.5 }: { speed?: number } = {}) {
	const fragment = Buffer.from(
		"fragmentShader:\x60uniform float u_digitPhase; varying vec2 vUv; void main(){gl_FragColor=vec4(vUv,u_digitPhase,1.); }\x60"
	);
	const pass = Buffer.from(
		"exports.source=\x60varying vec2 vUv; uniform float offsetX; uniform float offsetY; void main(){gl_FragColor=vec4(vUv,offsetX,offsetY);}\x60;"
	);
	const data = {
		fragment,
		animation: undefined,
		kernel: undefined,
		kernelVertex: undefined,
		stages: [pass, ...Array<typeof pass>(4).fill(Buffer.alloc(1))],
		textures: [],
	};
	return { width: 1920, height: 1080, values: [speed], data };
}
describe("neon countdown", () => {
	it.each([
		[625, 3],
		[625.001, 2],
		[1125, 2],
		[1125.001, 1],
	])("holds the previous numeral through %f ms", (ms, digit) => {
		expect(neonMotion({ ms, aspect: 1 })[8]).toBe(digit);
	});
	it("uses independent ring rotations and delays the particle strike", () => {
		const mid = neonMotion({ ms: 850, aspect: 1 });
		expect(mid[4]).toBeCloseTo(-20);
		expect(mid[5]).toBeCloseTo(16);
		expect(mid[6]).toBeCloseTo(-12);
		expect(mid[9]).toBeCloseTo(0.375);
		const strike = neonMotion({ ms: 1625, aspect: 1 });
		expect(strike[1]).toBeCloseTo(0.875);
		expect(strike[2]).toBeCloseTo(0.293002903, 6);
		expect(strike[7]).toBeCloseTo(0.749153554, 6);
		expect(strike[10]).toBeCloseTo(-0.236981839, 6);
		expect(strike[11]).toBeCloseTo(1.0245223, 6);
	});
	it("settles the final burst at exactly zero to stop bouncing", () => {
		expect(neonMotion({ ms: 2199, aspect: 1 })[10]).toBeGreaterThan(0);
		const tail = neonMotion({ ms: 2200, aspect: 1 });
		expect(tail[10]).toBe(0);
		expect(tail[9]).toBe(0.75);
		expect(tail[7]).toBe(0);
		expect(tail[3]).toBe(0);
	});
	it("ramps the chromatic split independently of the particle mask", () => {
		expect(neonAberration({ ms: 60 })).toEqual([0, 0]);
		expect(neonAberration({ ms: 1625 })[0]).toBeCloseTo(0.373975217, 6);
		expect(neonAberration({ ms: 1900 })[1]).toBeCloseTo(0.28);
		expect(neonAberration({ ms: 2500 })).toEqual([0, 0]);
	});
	it("keeps the established aspect across seeks and retimes the square plane", () => {
		const draw = ({ speed }: { speed: number }) => {
			const graph = neonGraph(plan({ speed }));
			expect(graph.passes).toHaveLength(3);
			expect(graph.passes[0].width).toBe(1024);
			expect(graph.passes[1].inputs.texture1).toBe(1);
			return (seconds: number) =>
				graph.timing({ seconds, time: seconds, duration: 30 });
		};
		const normal = draw({ speed: 0.5 });
		const fast = draw({ speed: 1 });
		expect(normal(0).readFloatLE(96)).toBe(1);
		expect(normal(0).readFloatLE(96)).toBe(Math.fround(16 / 9));
		expect(normal(1.625)).toEqual(fast(0.8125));
		expect(normal(0)).toEqual(normal(3));
		expect(normal(1.625)).toEqual(normal(4.625));
	});
	it("validates the package and rejects invalid speed values", () => {
		const p = plan();
		p.data.stages.pop();
		expect(() => neonGraph(p)).toThrow(/Incomplete/);
		const invalid = neonGraph(plan({ speed: 1.1 }));
		expect(() => invalid.timing({ seconds: 0, time: 0, duration: 5 })).toThrow(
			/clock/
		);
	});
});
