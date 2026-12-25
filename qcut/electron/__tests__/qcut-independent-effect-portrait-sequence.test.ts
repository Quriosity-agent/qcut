// @vitest-environment node
import { describe, expect, it } from "vitest";
import { straightPalette } from "../qcut-independent-effect/palette-texture.js";
import { portraitSequenceGraph } from "../qcut-independent-effect/portrait-sequence.js";
import { PORTRAIT_SEQUENCES } from "../qcut-independent-effect/portrait-sequence-presets.js";

const [confetti, coins, neon, love, dissolve, sparkle] = PORTRAIT_SEQUENCES;
function graph({
	profile,
	values = [],
}: {
	profile: (typeof PORTRAIT_SEQUENCES)[number];
	values?: number[];
}) {
	return portraitSequenceGraph({
		profile,
		width: 480,
		height: 640,
		values,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 uv1; void main(){}")
		),
	});
}
describe("segmented sequence materials", () => {
	it("keeps both sides of the matte in lockstep at the measured frame rates", () => {
		for (const [profile, expected] of [
			[coins, [0, 3, 7, 11, 15, 19, 23, 27]],
			[confetti, [0, 8, 17, 26, 35, 43, 52, 61]],
		] as const) {
			const g = graph({ profile });
			for (const [i, n] of expected.entries())
				expect(g.indices({ seconds: i / 4 })).toEqual([n, n]);
		}
	});
	it("keeps the double precision confetti clock at three seconds", () => {
		expect(graph({ profile: confetti }).indices({ seconds: 3 })).toEqual([
			104, 104,
		]);
	});
	it("separates the static glow and looping heart, even on reverse seeks", () => {
		const g = graph({ profile: love });
		expect(g.indices({ seconds: 3 })).toEqual([0, 6]);
		expect(g.indices({ seconds: 0.25 })).toEqual([0, 4]);
		expect(g.passes.at(-1)?.inputs).toMatchObject({
			background: 0,
			foreground: 1,
		});
	});
	it("wraps the neon loop and independently controls foreground movement", () => {
		const g = graph({ profile: neon });
		expect(g.indices({ seconds: 1.75 })).toEqual([1]);
		expect(
			g.timing({ seconds: 1, time: 1, duration: 3 }).readFloatLE()
		).toBeCloseTo(0.6);
		expect(
			graph({ profile: neon, values: [0] }).indices({ seconds: 15 })
		).toEqual([0]);
	});
	it("applies dissolve speed before quantizing the sequence duration", () => {
		for (const [speed, seconds, index] of [
			[0.45, 4, 20],
			[0.4, 0.5, 35],
			[0.6, 1, 45],
			[0.8, 1, 18],
			[0.8, 1.5, 26],
			[0.92, 5, 8],
		] as const) {
			const g = graph({ profile: dissolve, values: [0.45, speed] });
			expect(g.indices({ seconds })).toEqual([index]);
		}
	});
	it("envelopes displacement only on sufficiently long clips", () => {
		const g = graph({ profile: dissolve });
		const offset = ({
			seconds,
			duration,
		}: {
			seconds: number;
			duration: number;
		}) => g.timing({ seconds, duration, time: seconds }).readFloatLE(32);
		expect(offset({ seconds: 0.25, duration: 3 })).toBeCloseTo(6.893939);
		expect(offset({ seconds: 2.75, duration: 3 })).toBeCloseTo(6.893939);
		expect(offset({ seconds: 0.25, duration: 1 })).toBeCloseTo(6.893939);
		expect(
			graph({ profile: dissolve, values: [0.45, 0.45, 0.45, 0.25, 0.45, 0] })
				.timing({ seconds: 0.25, duration: 1, time: 0.25 })
				.readFloatLE(32)
		).toBeCloseTo(22.75);
		expect(g.indices({ seconds: 1.75 })).toEqual([39]);
	});
	it("repeats the straight-alpha sparkle atlas past the short edge", () => {
		const g = graph({ profile: sparkle });
		expect(g.indices({ seconds: 1.75 })).toEqual([13]);
		expect(g.passes[1].source).toContain("fract(");
		expect(sparkle.streams[0].straightAlpha).toBe(true);
	});
	it("preserves straight color even when alpha is zero", () => {
		const header = Buffer.alloc(8);
		const chunk = ({ name, bytes }: { name: string; bytes: number[] }) => {
			const h = Buffer.alloc(8);
			h.writeUInt32BE(bytes.length);
			h.write(name, 4);
			return Buffer.concat([h, Buffer.from(bytes), Buffer.alloc(4)]);
		};
		const png = Buffer.concat([
			header,
			chunk({ name: "IHDR", bytes: [0, 0, 0, 1, 0, 0, 0, 1, 8, 3, 0, 0, 0] }),
			chunk({ name: "PLTE", bytes: [255, 38, 6, 8, 11, 27] }),
			chunk({ name: "tRNS", bytes: [0] }),
		]);
		const palette = straightPalette({ png });
		expect(
			palette?.expand({ pixels: Buffer.from([0, 0, 0, 255, 1, 0, 0, 255]) })
		).toEqual(Buffer.from([255, 38, 6, 0, 8, 11, 27, 255]));
		expect(() =>
			palette?.expand({ pixels: Buffer.from([2, 0, 0, 255]) })
		).toThrow();
		expect(() => straightPalette({ png: png.subarray(0, -1) })).toThrow();
	});
	it("rejects invalid controls and mismatched passes", () => {
		expect(() => graph({ profile: coins, values: [Number.NaN] })).toThrow();
		expect(() =>
			portraitSequenceGraph({
				profile: love,
				width: 480,
				height: 640,
				values: [],
				shaders: [],
			})
		).toThrow();
	});
});
