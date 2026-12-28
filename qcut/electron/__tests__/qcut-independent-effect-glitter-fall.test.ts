import { describe, expect, it } from "vitest";
import {
	glitterClock,
	portraitGlitterFall,
} from "../qcut-independent-effect/portrait-glitter-fall.js";
import { PORTRAIT_GLITTER_FALL } from "../qcut-independent-effect/portrait-glitter-fall-preset.js";

describe("falling glitter", () => {
	it("preserves the float slider at frame boundaries and primes both plates on seek", () => {
		const sample = glitterClock({ speed: 0.15, frameRate: 2 });
		const index = (seconds: number) => sample({ seconds, duration: 15 }).index;
		expect([0, 0.5, 1, 4, 4.5, 12, 0].map(index)).toEqual([
			0, 9, 20, 86, 6, 80, 0,
		]);
		expect(() => index(-0.1)).toThrow(/clock/);
	});
	it("maps the two video planes to one clock with independent placement", () => {
		const [profile] = PORTRAIT_GLITTER_FALL;
		expect(profile.clips.map((clip) => clip.frames)).toEqual([90, 90]);
		const graph = portraitGlitterFall({
			width: 480,
			height: 640,
			frameRate: 4,
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			values: [],
		});
		expect(graph.indices({ seconds: 0.75, duration: 3 })).toEqual({
			clips: [15, 15],
			streams: [],
		});
		const [spark, coat] = graph.passes.slice(1, 3);
		expect(spark.inputs.u_tex).toBe(-4);
		expect(coat.inputs.u_src1).toBe(-3);
		expect(spark.uniforms.fit).toEqual([1 / 0.675, 0.75 / 0.675]);
		expect(coat.uniforms.fit).toEqual([
			expect.closeTo(1 / 0.975),
			expect.closeTo(0.75 / 0.975),
		]);
	});
	it("fades only the final 300 ms without restarting the plates", () => {
		const sample = glitterClock({ speed: 1, frameRate: 30 });
		expect(sample({ seconds: 2.85, duration: 3 }).intensity).toBeCloseTo(0.5);
		expect(sample({ seconds: 2.85, duration: 6 }).intensity).toBe(1);
		expect(sample({ seconds: 6, duration: 6 }).intensity).toBe(0);
	});
});
