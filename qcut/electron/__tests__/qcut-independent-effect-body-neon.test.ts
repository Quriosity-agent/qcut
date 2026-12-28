import { describe, it, expect } from "vitest";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";
import { BODY_NEON } from "../qcut-independent-effect/body-neon-presets.js";
import { neonMotion } from "../qcut-independent-effect/body-neon.js";
import { bodyTrailGraph } from "../qcut-independent-effect/body-trail.js";

function pose({ missing = -1 }: { missing?: number } = {}): BodyPose {
	return {
		rect: { x: 0, y: 0, width: 1, height: 1 },
		points: Array.from({ length: 18 }, (_, id) => ({
			x: id === missing ? 1 : id / 20,
			y: id <= 7 ? 0.8 : 0.2,
			score: id === missing ? 0 : 1,
			valid: id !== missing,
		})),
	};
}
function graph({ values = [] }: { values?: number[] } = {}) {
	return bodyTrailGraph({
		width: 432,
		height: 768,
		profile: BODY_NEON[0],
		values,
		readPose: () => pose(),
		shaders: [
			Buffer.from("uniform float u_Alpha;"),
			Buffer.from("texture2D(u_albedo, uv0)"),
			...Array.from({ length: 3 }, () => Buffer.alloc(0)),
		],
	});
}
describe("neon wrist and ankle trails", () => {
	it("projects a downsampled brush and feeds back only the white core", () => {
		const effect = graph();
		const { passes, history } = effect;
		expect(passes).toHaveLength(11);
		expect(
			passes.slice(0, 4).map(({ width, height }) => [width, height])
		).toEqual([
			[129, 230],
			[129, 230],
			[180, 320],
			[129, 230],
		]);
		expect(passes[1].inputs.qParticleBase).toBe(1);
		expect(passes[0].uniforms.u_lineWidth).toBeCloseTo(14.9);
		expect(passes[1].uniforms.u_saturation).toBeCloseTo(2 / 3);
		expect(history).toEqual([{ source: 5, depth: 1, stride: 1 }]);
		expect(passes[4].inputs.u_Input).toBe(4);
		expect(passes[4].source).toContain("qClock.x>0.");
		expect(passes[5].inputs.u_InputTex).toBe(4);
		expect(passes[9].inputs).toEqual({ u_albedo: 5, u_Blur: 7, u_Blur1: 9 });
		expect(passes[10].inputs).toEqual({ mainTexture: 0, inputTex1: 10 });
		const stamp = { seconds: 0, duration: 4, change: 0 };
		const start = effect.historyTiming(stamp);
		expect(start.readFloatLE(0)).toBeCloseTo(230 / 129);
		expect(start.readFloatLE(4 * 32)).toBe(0);
		const next = effect.historyTiming({ ...stamp, seconds: 1 / 24, change: 2 });
		expect(next.readFloatLE(4 * 32)).toBe(1);
		expect(next.readFloatLE(4)).toBe(2);
		expect(next.readFloatLE(36)).toBe(2);
		expect(
			effect
				.historyTiming({ ...stamp, seconds: 1 / 24, change: 1 })
				.equals(next)
		).toBe(true);
		expect(effect.historyTiming(stamp).equals(start)).toBe(true);
	});
	it.each([
		{ range: 0, hands: 2.5, feet: 0 },
		{ range: 0.3333333, hands: 2.5, feet: 2.5 },
		{ range: 0.6666666, hands: 2.5, feet: 2.5 },
		{ range: 1, hands: 0, feet: 2.5 },
	])("respects the range boundary $range with separate hues", ({
		range,
		hands,
		feet,
	}) => {
		const { passes } = graph({ values: [1, 0.75, range] });
		expect(passes[0].uniforms).toMatchObject({
			u_Intensity: hands,
			u_saturation: 0.75,
			u_lineWidth: 10,
		});
		expect(passes[1].uniforms.u_Intensity).toBe(feet);
		expect(passes[1].uniforms.u_saturation).toBeCloseTo(0.75 + 2 / 3);
	});
	it("uses independent slot cursors and suppresses only the lost ankle", () => {
		const draw = neonMotion({ aspect: 1, lifetime: 1 });
		const first = draw({ time: 0, seconds: 0, pose: pose() });
		expect(first).toEqual([[], [], [], []]);
		const next = draw({ time: 1, seconds: 1 / 24, pose: pose() });
		const weight = 0.35 / (1 - 0.65 ** 8);
		for (const [slot, id] of [4, 7, 10, 13].entries()) {
			const [x, y, , , otherX, otherY] = next[slot];
			expect((x + otherX) / 2).toBeCloseTo((id / 10 - 1) * weight);
			expect((y + otherY) / 2).toBeCloseTo((slot < 2 ? 0.6 : -0.6) * weight);
		}
		const loss = draw({
			time: 2,
			seconds: 2 / 24,
			pose: pose({ missing: 10 }),
		});
		expect(loss.map((line) => line.length)).toEqual([16, 16, 0, 16]);
		expect(draw({ time: 2, seconds: 2 / 24, pose: pose() })).toEqual(loss);
		expect(draw({ time: 3, seconds: 3 / 24, pose: pose() })[2]).toHaveLength(0);
		expect(draw({ time: 4, seconds: 4 / 24, pose: pose() })[2]).toHaveLength(
			16
		);
		expect(draw({ time: 0, seconds: 0, pose: null })).toEqual(first);
	});
	it("ages a retained strip without inventing new motion after a dropout", () => {
		for (const lifetime of [0.1, 2]) {
			const draw = neonMotion({ aspect: 1, lifetime });
			for (let time = 0; time < 10; time++)
				draw({ time, seconds: time / 24, pose: pose() });
			const still = draw({ time: 10, seconds: 0.6, pose: null });
			if (lifetime === 2) expect(still[0].length).toBeGreaterThanOrEqual(16);
			else expect(still[0]).toHaveLength(0);
			expect(draw({ time: 11, seconds: 3, pose: null })[0]).toHaveLength(0);
		}
	});
});
