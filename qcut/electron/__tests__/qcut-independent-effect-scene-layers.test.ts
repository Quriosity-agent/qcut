// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	inlineMaterial,
	postMaterial,
} from "../qcut-independent-effect/scene-inline.js";
import {
	flickerClock,
	rippleClock,
} from "../qcut-independent-effect/scene-layers.js";

describe("inline scene passes", () => {
	it("keeps literal uniforms local to each shader", () => {
		const part = ({ color, scale }: { color: number; scale: number }) =>
			"uniforms:{light:{value:new THREE.Color(" +
			color +
			")},scale:{value:" +
			scale +
			"}},fragmentShader:`varying vec2 uv;uniform float t;void main(){gl_FragColor=vec4(t);}`";
		const text =
			part({ color: 255, scale: 1 }) + part({ color: 16711680, scale: 0.5 });
		expect(inlineMaterial({ text }).uniforms).toMatchObject({
			light: [0, 0, 1],
			scale: 1,
		});
		const next = inlineMaterial({ text, index: 1, replace: { t: "qClock.x" } });
		expect(next.uniforms).toMatchObject({ light: [1, 0, 0], scale: 0.5 });
		expect(next.source).toContain("#define t (qClock.x)");
		expect(() => inlineMaterial({ text, index: 2 })).toThrow("Missing literal");
		expect(() =>
			inlineMaterial({ text: part({ color: 16777216, scale: 1 }) })
		).toThrow("Invalid scene color");
		expect(() =>
			inlineMaterial({ text: "fragmentShader:`${unsafe()}`" })
		).toThrow("Missing literal");
	});
	it("binds only known float parameters within the layer clock capacity", () => {
		const text =
			"exports.source=`varying vec2 vUv;uniform float time;void main(){gl_FragColor=vec4(time);}`;";
		expect(postMaterial({ text, names: ["time"] })).toContain(
			"#define time qClock.x"
		);
		expect(() => postMaterial({ text, names: ["other"] })).toThrow(
			"Missing animated"
		);
		expect(() => postMaterial({ text, names: Array(9).fill("time") })).toThrow(
			"Too many"
		);
	});
	it("reconstructs entry, peak and falloff directly at the seek time", () => {
		expect(flickerClock({ ms: 1500 })).toEqual([0.5, 0.16, 18, 1.03, 1]);
		expect(flickerClock({ ms: 2950 })).toEqual([0, 0, 0, 1, 0]);
		expect(flickerClock({ ms: 60 })).toEqual([0, 0, 0, 1, 0]);
		expect(flickerClock({ ms: 225 })[2]).toBeCloseTo(9, 8);
		expect(flickerClock({ ms: 2775 })[4]).toBeCloseTo(1 - Math.sqrt(0.75), 8);
	});
	it("delays the second reveal while sharing the scene aspect", () => {
		const mask = ({ index, ms }: { index: number; ms: number }) =>
			rippleClock({ index, ms, aspect: 9 / 16 });
		expect(mask({ index: 2, ms: 405 })).toEqual([0.405, 0.00200276473, 9 / 16]);
		expect(mask({ index: 1, ms: 405 })[1]).toBeGreaterThan(0.2);
		expect(mask({ index: 2, ms: 2800 })[1]).toBe(1.5);
		expect(mask({ index: 1, ms: 0 })[0]).toBe(0.00208);
	});
});
