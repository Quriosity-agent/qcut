// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MULTI_ASPECT_SEQUENCES } from "../qcut-independent-effect/multi-aspect-sequences.js";
import {
	createSequenceBlend,
	selectSequenceTexture,
	sequenceFrameIndex,
} from "../qcut-independent-effect/sequence.js";
import { SEQUENCE_PRESETS } from "../qcut-independent-effect/sequence-presets.js";

function preset({ kind }: { kind: string }) {
	const profile = MULTI_ASPECT_SEQUENCES.find((entry) => entry.kind === kind);
	if (!profile) throw new Error(`Missing ${kind} preset`);
	return profile;
}

describe("multi-aspect sequence playback", () => {
	it("selects the nearest authored aspect without changing the cached preset", () => {
		const brush = preset({ kind: "brush-pass" });
		const gold = preset({ kind: "spot-gold" });
		for (const profile of [brush, gold]) {
			expect(
				selectSequenceTexture({ profile, width: 90, height: 120 })
			).toMatchObject({
				directory: profile.portrait?.directory,
				sha256: profile.portrait?.sha256,
				size: profile.portrait?.size,
			});
			expect(selectSequenceTexture({ profile, width: 9, height: 10 })).toBe(
				profile
			);
			expect(selectSequenceTexture({ profile, width: 4, height: 3 })).toBe(
				profile
			);
			expect(profile.portrait?.sha256).not.toBe(profile.sha256);
		}
		expect(
			selectSequenceTexture({ profile: brush, width: 4, height: 5 }).prefix
		).toBe("116_");
		expect(
			selectSequenceTexture({ profile: gold, width: 4, height: 5 }).prefix
		).toBe("bg_");
	});
	it("resolves a linear AE half-frame and restarts on the composition boundary", () => {
		const profile = preset({ kind: "brush-pass" });
		expect(
			[0.75, 1.75, 2.89, 2.9, 0.75].map((seconds) =>
				sequenceFrameIndex({ profile, seconds })
			)
		).toEqual([7, 17, 29, 0, 7]);
		expect(sequenceFrameIndex({ profile, seconds: 1.45, value: 1 })).toBe(0);
	});
	it("distinguishes held and looping last textures before the next key", () => {
		const index = ({ kind }: { kind: string }) =>
			sequenceFrameIndex({ profile: preset({ kind }), seconds: 2.9999 });
		expect(index({ kind: "stars-floating" })).toBe(71);
		expect(index({ kind: "passion" })).toBe(0);
	});
	it("moves the gold texture pivot only when the wide aspect is nearest", () => {
		const frame = Uint8Array.from(
			[20, 60, 100, 140].flatMap((value) => [value, 0, 0, 255])
		);
		const red = ({ width, height }: { width: number; height: number }) => {
			const draw = createSequenceBlend({
				width,
				height,
				profile: {
					textureWidth: 2,
					textureHeight: 2,
					blend: "normal",
					landscape: preset({ kind: "spot-gold" }).landscape,
				},
			});
			return draw({ input: new Uint8Array(width * height * 4), frame })[0];
		};
		expect(red({ width: 4, height: 3 })).toEqual(20);
		expect(red({ width: 4, height: 2 })).toEqual(22);
	});
	it("keeps package permissions and control defaults when joining the library", () => {
		for (const profile of MULTI_ASPECT_SEQUENCES) {
			expect(
				SEQUENCE_PRESETS.filter(
					(entry) =>
						entry.effectId === profile.effectId || entry.kind === profile.kind
				)
			).toEqual([profile]);
			expect(Boolean(profile.vip)).toBe(profile.kind !== "irregular-frame");
			expect(profile.size).toBeLessThan(15 * 1024 * 1024);
		}
		expect(preset({ kind: "passion" }).secondaryDefault).toBe(0.5);
		expect(preset({ kind: "irregular-frame" }).slider).toBe(
			"effects_adjust_background_animation"
		);
	});
});
