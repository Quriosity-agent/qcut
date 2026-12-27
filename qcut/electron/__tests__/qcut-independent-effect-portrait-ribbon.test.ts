// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PORTRAIT_RIBBONS } from "../qcut-independent-effect/portrait-ribbon-presets.js";
import {
	ribbonGraph,
	ribbonCenter,
	ribbonSettings,
	ribbonFrame,
	ribbonEnvelope,
} from "../qcut-independent-effect/portrait-ribbon.js";

const [spark, rainbow] = PORTRAIT_RIBBONS;
const graphFor = ({
	profile = rainbow,
	values = [],
}: {
	profile?: (typeof PORTRAIT_RIBBONS)[number];
	values?: number[];
}) =>
	ribbonGraph({
		profile,
		values,
		width: 481,
		frameRate: 4,
		height: 641,
		maskWidth: 2,
		maskHeight: 2,
		shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
	});

describe("animated portrait ribbons", () => {
	it("keeps the translucent outermost matte pixels in the bounding rectangle", () => {
		const size = { width: 4, height: 4 };
		const bytes = new Uint8Array(16);
		expect(ribbonCenter({ ...size, bytes })).toEqual([0.5, 0.5]);
		bytes[4] = 1;
		bytes[9] = 255;
		expect(ribbonCenter({ ...size, bytes })).toEqual([0.25, 0.5]);
		expect(() => ribbonCenter({ ...size, bytes: bytes.slice(1) })).toThrow(
			/size/
		);
	});
	it("anchors both the color and bloom fades to the actual clip length", () => {
		expect(ribbonEnvelope({ seconds: 0, duration: 4 })).toBe(0);
		expect(ribbonEnvelope({ seconds: 3.75, duration: 4 })).toBeCloseTo(0.25);
		expect(ribbonEnvelope({ seconds: 3.75, duration: 12 })).toBe(1);
		expect(ribbonEnvelope({ seconds: 1.75, duration: 2 })).toBe(1);
		expect(ribbonEnvelope({ seconds: 4.2, duration: 4 })).toBe(0);
	});
	it("uses distinct edge controls and a signed rotation", () => {
		expect(
			ribbonSettings({ profile: spark, values: [0.5, 0.8, 0.2, 0.33, 0.15] })
		).toMatchObject({
			spread: 1.5,
			distance: 1.5,
			scale: 1.04,
			background: 0.8,
			gain: 0.8,
		});
		expect(
			ribbonSettings({ profile: rainbow, values: [0, 0, 0, 0, 0] })
		).toMatchObject({
			angle: -0.02,
			spread: 0,
			distance: 0,
			blur: 0,
			background: 0,
			gain: 0.5,
		});
		expect(ribbonSettings({ profile: rainbow, values: [] })).toMatchObject({
			angle: 0.02,
			spread: 1,
			distance: 2,
			blur: 18,
		});
	});
	it("primes the video on the first traversal and wraps the 60 Hz clip", () => {
		const graph = graphFor({});
		expect(
			[0, 0.25, 7.5, 7.75].map((seconds) => graph.indices({ seconds })[0])
		).toEqual([0, 6, 36, 44]);
		expect(
			graphFor({ profile: spark, values: [0.5, 0.8, 0.2, 0.33] }).indices({
				seconds: 0.25,
			})
		).toEqual([6]);
	});
	it("recomputes priming from the project clock when seeking across uneven loops", () => {
		const index = ({
			frame,
			profile,
			rate,
		}: {
			frame: number;
			profile: typeof rainbow | typeof spark;
			rate: number;
		}) => ribbonFrame({ profile, frameRate: 24, rate, seconds: frame / 24 });
		expect(
			[0, 3, 24, 150, 160, 180, 327, 500, 720, 1527, 1581].map((frame) =>
				index({ frame, profile: rainbow, rate: 1 })
			)
		).toEqual([0, 2, 30, 198, 11, 37, 30, 60, 150, 14, 86]);
		expect(
			[0, 49, 1506, 1507, 1527, 1581].map((frame) =>
				index({ frame, profile: spark, rate: 0.995 })
			)
		).toEqual([0, 64, 76, 78, 104, 176]);
	});
	it("keeps noise and color buffers independent at each preset's resolution", () => {
		for (const profile of PORTRAIT_RIBBONS) {
			const graph = graphFor({ profile });
			expect(graph.history).toEqual([
				{ source: 11, depth: 1, stride: 1 },
				{ source: 13, depth: 1, stride: 1 },
			]);
			expect(graph.passes[12]).toMatchObject(
				profile.layout === "spark"
					? { width: 240, height: 320 }
					: { width: 481, height: 641 }
			);
			expect(graph.passes[13].inputs._MainTex).toBe(
				profile.layout === "spark" ? -2 : -3
			);
			expect(graph.passes[14]).toMatchObject({ width: 168, height: 224 });
		}
	});
	it("clears both caches at a discontinuity while preserving a repeated frame", () => {
		const graph = graphFor({});
		const read = ({ change, seconds }: { change: number; seconds: number }) => {
			const clock = graph.historyTiming({ change, seconds, duration: 12 });
			return [
				clock.readFloatLE(9 * 32),
				clock.readFloatLE(11 * 32),
				clock.readFloatLE(12 * 32 + 8),
			];
		};
		expect(read({ change: 0, seconds: 0 })).toEqual([1, 1, 1]);
		expect(read({ change: 2, seconds: 1 / 24 })).toEqual([0, 0, 0]);
		expect(read({ change: 1, seconds: 1 / 24 })).toEqual([0, 0, 0]);
		expect(read({ change: 0, seconds: 4 })).toEqual([1, 1, 1]);
	});
});
