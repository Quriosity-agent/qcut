// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	goldStarsLayout,
	goldStarsPlan,
} from "../qcut-independent-effect/layer-gold-stars.js";
import { LAYER_GOLD_STARS_PRESETS } from "../qcut-independent-effect/layer-gold-stars-presets.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";
const [profile] = LAYER_GOLD_STARS_PRESETS;
const fragment = Buffer.from("varying vec2 uv0;void main(){}");
function scene({
	values = [],
	width = 1920,
	height = 1080,
}: {
	values?: number[];
	width?: number;
	height?: number;
} = {}) {
	return {
		width,
		height,
		profile,
		values,
		data: {
			fragment,
			stages: [fragment],
			textures: [],
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
describe("gold stars", () => {
	it("reads only the pinned pair for the closest authored ratio", () => {
		for (const [width, height, start] of [
			[96, 96, 4],
			[80, 144, 2],
			[80, 200, 2],
			[96, 128, 2],
			[128, 96, 0],
			[160, 80, 0],
			[160, 90, 0],
			[188, 80, 0],
			[148, 80, 0],
		]) {
			const { clips } = goldStarsPlan(scene({ width, height }));
			expect(clips).toEqual(profile.clips.slice(start, start + 2));
		}
		expect(goldStarsLayout({ width: 3, height: 4 }).offset).toBeCloseTo(
			-0.0395833254,
			7
		);
		expect(goldStarsLayout({ width: 9, height: 16 }).offset).toBe(0);
		expect(goldStarsLayout({ width: 16, height: 9 }).size).toEqual([1001, 562]);
	});
	it("screens both clips together before white balance and the source composite", () => {
		const { graph } = goldStarsPlan(scene());
		expect(graph.passes.map((p) => p.inputs)).toMatchObject([
			{ u_seqTexture: -1 },
			{ u_seqTexture: -2 },
			{ background: 1, foreground: 2 },
			{ u_inputTexture: 3 },
			{ background: 0, foreground: 4 },
			{ original: 0, rendered: 5 },
		]);
	});
	it("matches the native color bias and half-range opacity slider", () => {
		for (const [intensity, color, opacity, red] of [
			[0, 0, 0, 0.96980208],
			[0.34, 0.5, 0.68, 1.00661588],
			[1, 1, 1, 1.05155015],
		]) {
			const { graph } = goldStarsPlan(
				scene({ values: [0.72, intensity, color] })
			);
			expect(graph.passes[3].uniforms).toMatchObject({
				u_redVec3: [
					expect.closeTo(red, 6),
					expect.any(Number),
					expect.any(Number),
				],
			});
			expect(
				graph.timing({ seconds: 0, duration: 10, time: 0 }).readFloatLE(4 * 32)
			).toBeCloseTo(opacity);
		}
	});
	it("primes only on the first lap and starts the next at the second key", () => {
		const { clips, timing } = goldStarsPlan(scene());
		const clock = layerVideoClock({ clip: clips[0], timing, frameRate: 12 });
		expect(
			[0, 1, 2, 35, 36, 37, 72, 1, 36].map(
				(frame) => clock({ seconds: frame / 12 }).index
			)
		).toEqual([0, 1, 3, 72, 1, 3, 2, 1, 1]);
	});
	it("rejects an invalid aspect and partial pairs before starting any workers", () => {
		expect(() => goldStarsPlan(scene({ width: 0 }))).toThrow(/aspect/);
		expect(() =>
			goldStarsPlan({
				...scene(),
				profile: { ...profile, clips: profile.clips.slice(0, 1) },
			})
		).toThrow(/footage/);
	});
});
