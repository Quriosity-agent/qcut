// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	filmShakeClock,
	filmShakeGraph,
} from "../qcut-independent-effect/seek-film-shake.js";
import { SEEK_FILM_SHAKE_PRESETS } from "../qcut-independent-effect/seek-film-shake-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

const clip = { width: 320, height: 180, frameRate: 24, values: [] };
const material = {
	...clip,
	shaders: [Buffer.from("void main(){}"), Buffer.from("void main(){}")],
};

describe("film shake", () => {
	it("pins all inputs and loops the 16 Hz dust independently of camera speed", () => {
		const [profile] = SEEK_FILM_SHAKE_PRESETS;
		const [stream] = profile.streams;
		const [strip] = stream.strips;
		expect(profile.textures).toHaveLength(3);
		for (const asset of [
			profile.fragment,
			...profile.stages,
			...profile.textures,
			strip,
		]) {
			expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
			expect(asset.size).toBeGreaterThan(0);
		}
		expect(
			[0, 1, 2, 41, 42, 43, 44].map((frame) =>
				streamIndex({
					seconds: frame / 24,
					frames: strip.frames,
					fps: stream.fps,
				})
			)
		).toEqual([0, 0, 1, 27, 0, 0, 1]);
	});
	it("matches measured camera transforms across out-of-order frame requests", () => {
		const settings = {
			...clip,
			seed: 1798153749,
			values: [0.72, 0.34, 0.64, 0.42, 0.48],
		};
		const clock = filmShakeClock(settings);
		const seek = ({ frame }: { frame: number }) =>
			clock({ seconds: frame / 24 });
		const last = seek({ frame: 79 });
		expect(last[0]).toBeCloseTo(1.9931407, 6);
		expect(last[4]).toBeCloseTo(0.0009227188, 8);
		const expected = [
			1.99445093, 0.0390304774, -0.0086508878, 1.99793375, 0.0023002997,
			-0.0040627066,
		];
		const next = seek({ frame: 3 });
		for (const [i, value] of expected.entries())
			expect(next[i]).toBeCloseTo(value, 6);
		expect(seek({ frame: 2 })).toEqual(seek({ frame: 0 }));
		expect(seek({ frame: 2 })).not.toEqual(next);
		expect(seek({ frame: 79 })).toEqual(last);
		expect(filmShakeClock(settings)({ seconds: 79 / 24 })).toEqual(last);
	});
	it("advances only once per input frame on slow footage", () => {
		const camera = filmShakeClock({
			...clip,
			frameRate: 12,
			seed: 1798153755,
			values: [1, 1, 1, 1, 1],
		});
		expect(camera({ seconds: 47 / 12 })[4]).toBeCloseTo(0.0068167602, 8);
		const portrait = filmShakeClock({
			...clip,
			frameRate: 8,
			width: 96,
			height: 128,
			seed: 1798153755,
			values: [0.72, 0.34, 0.64, 0.42, 0.48],
		});
		expect(portrait({ seconds: 15 / 8 })[2]).toBeCloseTo(-0.0139844557, 7);
	});
	it("keeps untouched startup values distinct from slider events", () => {
		const start = filmShakeGraph(material);
		const defaults = filmShakeGraph({
			...material,
			values: [1, 0.5, 0.5, 0.5, 0.5],
		});
		expect(start.passes[1].uniforms).toMatchObject({
			how: 1,
			alphaFactor: 1,
			intensity: 1,
		});
		expect(defaults.passes[1].uniforms).toMatchObject({
			how: 1,
			alphaFactor: 0.5,
			intensity: 0.5,
		});
		expect(start.clock({ seconds: 0.15 })).toEqual(start.clock({ seconds: 0 }));
		expect(defaults.clock({ seconds: 0.15 })).not.toEqual(
			defaults.clock({ seconds: 0 })
		);
	});
	it("preserves an explicit zero and composites the stored alpha against the original", () => {
		const { passes, clock, premultiply } = filmShakeGraph({
			...material,
			values: [0, 0, 0, 0, 0],
		});
		expect(passes[1]).toMatchObject({
			sourceAlpha: true,
			uniforms: { how: 0, alphaFactor: 0, intensity: 0 },
			inputs: { inputImageTexture: 1, _MainTex: -4 },
		});
		expect(passes[2].inputs).toEqual({ original: 0, rendered: 2 });
		expect(premultiply).toEqual({
			name: SEEK_FILM_SHAKE_PRESETS[0].textures[1].name,
			rounding: "byte",
		});
		for (const seconds of [0, 2.5, 10])
			expect(clock({ seconds }).map(Math.abs)).toEqual([
				2, 0, 0, 2, 0, 0, 0, 0,
			]);
	});
	it("skips directly to long clips and rejects invalid times", () => {
		const camera = filmShakeClock(clip);
		const out = camera({ seconds: 3600 });
		expect(out).toEqual(filmShakeClock(clip)({ seconds: 3600 }));
		expect(out).not.toEqual(camera({ seconds: 0 }));
		for (const seconds of [
			-0.01,
			Number.NaN,
			Number.POSITIVE_INFINITY,
			Number.MAX_VALUE,
		]) {
			expect(() => camera({ seconds })).toThrow(RangeError);
		}
	});
});
