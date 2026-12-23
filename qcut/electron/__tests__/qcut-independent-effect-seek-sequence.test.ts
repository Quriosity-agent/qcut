// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SEEK_SEQUENCES } from "../qcut-independent-effect/seek-sequences.js";
import {
	advancedSequenceTime,
	shakeSequenceInput,
} from "../qcut-independent-effect/sequence-motion.js";
import {
	createSequenceBlend,
	selectSequenceTexture,
	sequenceFrameIndex,
} from "../qcut-independent-effect/sequence.js";
import { SEQUENCE_PRESETS } from "../qcut-independent-effect/sequence-presets.js";

function preset({ kind }: { kind: string }) {
	const item = SEEK_SEQUENCES.find((profile) => profile.kind === kind);
	if (!item) throw new Error(`Missing ${kind}`);
	return item;
}

describe("seekable texture sequences", () => {
	it("matches the native strict aspect boundaries including ultrawide", () => {
		const profile = preset({ kind: "tape-iii" });
		const source = ({ width, height }: { width: number; height: number }) =>
			selectSequenceTexture({ profile, width, height }).prefix;
		expect(source({ width: 21, height: 32 })).toBe("09-16-");
		expect(source({ width: 7, height: 8 })).toBe("03-4-");
		expect(source({ width: 7, height: 6 })).toBe("01-1-");
		expect(source({ width: 14, height: 9 })).toBe("04-3-");
		expect(source({ width: 23, height: 10 })).toBe("016-9-");
		expect(source({ width: 24, height: 10 })).toBe("02.35-1-");
	});
	it("selects separate DV grain and frame clocks", () => {
		const profile = preset({ kind: "dv-frame" });
		const grain = profile.screenLayer;
		if (!grain) throw new Error("Missing grain layer");
		expect(sequenceFrameIndex({ profile, seconds: 1 })).toBe(5);
		expect(sequenceFrameIndex({ profile: grain, seconds: 1 })).toBe(0);
		expect(grain.sha256).not.toBe(profile.sha256);
	});
	it("holds on the final texture rather than looping the flash", () => {
		const profile = preset({ kind: "focus-reticle" });
		expect(sequenceFrameIndex({ profile, seconds: 0.4 })).toBe(12);
		expect(sequenceFrameIndex({ profile, seconds: 3 })).toBe(16);
	});
	it("advances by the preceding rounded delta on a random seek", () => {
		const sample = ({ frame }: { frame: number }) =>
			advancedSequenceTime({ seconds: frame / 6, frameRate: 6 });
		expect(sample({ frame: 0 })).toBe(0);
		expect(sample({ frame: 5 })).toBe(0.999999);
		expect(sample({ frame: 2 })).toBe(0.499999);
		expect(
			sequenceFrameIndex({
				profile: preset({ kind: "star-flash" }),
				seconds: sample({ frame: 2 }),
			})
		).toBe(7);
		expect(() => advancedSequenceTime({ seconds: 1, frameRate: 0 })).toThrow(
			/frame rate/
		);
	});
	it("rotates screen color around the gray axis without changing input alpha", () => {
		const options = {
			width: 1,
			height: 1,
			profile: {
				...preset({ kind: "star-flash" }),
				textureWidth: 1,
				textureHeight: 1,
			},
		};
		const draw = createSequenceBlend({ ...options, hue: 1 / 3 });
		expect([
			...draw({
				input: Uint8Array.of(0, 0, 0, 77),
				frame: Uint8Array.of(255, 0, 0, 255),
			}),
		]).toEqual([0, 0, 255, 77]);
		expect(() => createSequenceBlend({ ...options, hue: NaN })).toThrow(/hue/);
	});
	it("uses the same shake direction at both sides of its turning point", () => {
		const input = Uint8Array.from({ length: 16 }, (_, i) => (i < 8 ? 0 : 255));
		const shifted = ({ frame }: { frame: number }) =>
			shakeSequenceInput({ input, width: 2, height: 2, seconds: frame / 12 });
		expect(shifted({ frame: 0 })[0]).toBe(4);
		expect(shifted({ frame: 0 })).toEqual(shifted({ frame: 8 }));
		expect(shifted({ frame: 4 })).not.toBe(input);
		expect(shifted({ frame: 4.5 })).toBe(input);
		expect(shifted({ frame: 9 })).toBe(input);
		expect(input[0]).toBe(0);
	});
	it("leaves the moving butterfly layer anchored to the upper left at any aspect", () => {
		const profile = {
			...preset({ kind: "butterflies" }),
			textureWidth: 2,
			textureHeight: 2,
		};
		const frame = Uint8Array.from(
			[20, 60, 100, 140].flatMap((value) => [value, 0, 0, 255])
		);
		for (const { width, height } of [
			{ width: 1, height: 2 },
			{ width: 2, height: 1 },
		]) {
			const draw = createSequenceBlend({ profile, width, height });
			expect(draw({ input: new Uint8Array(8), frame })[0]).toBe(20);
		}
	});
	it("registers each package once and checks all aspect digests", () => {
		for (const profile of SEEK_SEQUENCES) {
			expect(
				SEQUENCE_PRESETS.filter(
					(other) =>
						other.kind === profile.kind || other.effectId === profile.effectId
				)
			).toEqual([profile]);
			for (const item of [profile, ...(profile.variants ?? [])]) {
				expect(item.sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(item.size + (profile.screenLayer?.size ?? 0)).toBeLessThan(
					15 * 1024 * 1024
				);
			}
		}
	});
});
