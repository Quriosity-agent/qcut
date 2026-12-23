// @vitest-environment node
import { describe, expect, it } from "vitest";
import { particleGraph } from "../qcut-independent-effect/seek-particle.js";
import { SEEK_PARTICLE_PRESETS } from "../qcut-independent-effect/seek-particle-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

describe.each(SEEK_PARTICLE_PRESETS)("particle material $kind", (profile) => {
	const { kind } = profile;
	const settings = {
		kind,
		width: 320,
		height: 180,
		values: [],
		fragments: [profile.fragment, ...profile.stages].map(() =>
			Buffer.from("void main() {}")
		),
	};
	it("pins every layer and only samples existing inputs", () => {
		const sequences = profile.streams.flatMap(({ strips }) => [...strips]);
		for (const pin of [
			profile.fragment,
			...profile.stages,
			...profile.textures,
			...sequences,
		]) {
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
		}
		const { passes } = particleGraph(settings);
		for (const [index, stage] of passes.entries()) {
			expect(stage.inputs.inputImageTexture).toBe(index);
			for (const input of Object.values(stage.inputs)) {
				expect(input).toBeLessThanOrEqual(index);
				expect(input).toBeGreaterThanOrEqual(
					-profile.textures.length - profile.streams.length
				);
			}
		}
		expect(() =>
			particleGraph({ ...settings, fragments: settings.fragments.slice(1) })
		).toThrow("Missing particle layer.");
	});
	it("keeps a zero slider separate from the package default", () => {
		const normal = particleGraph(settings);
		expect(normal.streamSpeed).toBeCloseTo(kind === "doodle" ? 0.995 : 1);
		const custom = particleGraph({ ...settings, values: [0, 0, 0] });
		expect(custom.streamSpeed).toBe(0.5);
		expect(custom.clock({ seconds: 12 })).toEqual([6]);
		expect(custom.clock({ seconds: 0 })).toEqual([0]);
		expect(custom.passes[0].uniforms.alphaFactor).toBe(0);
		if (kind === "heart-river") {
			expect(normal.passes[1].uniforms.effects_adjust_intensity).toBe(0);
			expect(custom.passes[1].uniforms.effects_adjust_intensity).toBe(3.5);
		}
	});
});
describe("particle seek phases", () => {
	it("holds both turnarounds of the 42-frame tail without restarting the intro", () => {
		const frames = [0, 94, 95, 96, 136, 137, 138, 178, 179, 180, 1];
		expect(
			frames.map((seconds) =>
				streamIndex({
					seconds,
					fps: 1,
					frames: 95,
					indexed: true,
					pingPongFrom: 53,
				})
			)
		).toEqual([0, 94, 94, 93, 53, 53, 54, 94, 94, 93, 1]);
		expect(
			streamIndex({ seconds: 95, fps: 1, frames: 95, indexed: true })
		).toBe(0);
	});
	it.each([
		-1,
		53.5,
		95,
		Infinity,
	])("rejects an invalid loop origin %d", (origin) => {
		expect(() =>
			streamIndex({
				seconds: 0,
				fps: 1,
				frames: 95,
				indexed: true,
				pingPongFrom: origin,
			})
		).toThrow(RangeError);
	});
});
