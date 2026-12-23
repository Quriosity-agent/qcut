// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { MATERIAL_SEQUENCES } from "../qcut-independent-effect/material-sequences.js";
import { SEQUENCE_PRESETS } from "../qcut-independent-effect/sequence-presets.js";
import { selectSequenceTexture } from "../qcut-independent-effect/sequence.js";
import {
	createSequenceLut,
	prepareSequenceMaterial,
	scaleSequenceInput,
} from "../qcut-independent-effect/sequence-material.js";

vi.mock("../qcut-independent-effect/texture-asset.js", () => ({
	readEffectAsset: async () => null,
}));

function preset({ kind }: { kind: string }) {
	const item = MATERIAL_SEQUENCES.find((profile) => profile.kind === kind);
	if (!item) throw new Error(`Missing ${kind}`);
	return item;
}

describe("sequence materials", () => {
	it("interpolates across tile rows and retains the input alpha", () => {
		const lut = new Uint8Array(512 * 512 * 4);
		for (let tile = 0; tile < 64; tile++) {
			const start = ((tile % 8) * 64 + Math.floor(tile / 8) * 32768) * 4;
			for (let y = 0; y < 64; y++) {
				for (let x = 0; x < 64; x++) {
					const offset = start + (y * 512 + x) * 4;
					lut[offset] = tile * 4;
					lut[offset + 1] = x * 4;
					lut[offset + 2] = y * 4;
				}
			}
		}
		const input = Uint8Array.of(
			255,
			0,
			31,
			19,
			127,
			255,
			255,
			73,
			0,
			0,
			0,
			114
		);
		const output = createSequenceLut({ lut })({ input });
		expect([...output]).toEqual([
			31, 252, 0, 19, 252, 126, 252, 73, 0, 0, 0, 114,
		]);
		expect(createSequenceLut({ lut, strength: 0 })({ input })).toBe(input);
		expect(createSequenceLut({ lut, strength: 0.5 })({ input })[0]).toBe(143);
	});
	it("rejects untrusted LUT shapes and invalid strengths", () => {
		expect(() => createSequenceLut({ lut: new Uint8Array(4) })).toThrow(/LUT/);
		const lut = new Uint8Array(512 * 512 * 4);
		for (const strength of [-1, 1.1, NaN])
			expect(() => createSequenceLut({ lut, strength })).toThrow(/LUT/);
	});
	it("uses the unscaled origin and clamps borders during a centered resize", () => {
		const input = Uint8Array.from(
			[0, 100, 200].flatMap((value) => [value, 0, 0, 255])
		);
		const sample = ({ scale }: { scale: number }) =>
			scaleSequenceInput({ input, width: 3, height: 1, scale });
		expect(sample({ scale: 0.95 })).toEqual(input);
		expect([...sample({ scale: 2 })].filter((_, i) => i % 4 === 0)).toEqual([
			50, 100, 150,
		]);
		expect(() => sample({ scale: 0 })).toThrow(/scale/);
	});
	it("switches both the stem and frame numbering of single-image variants", () => {
		const profile = preset({ kind: "retro-border-ii" });
		const wide = selectSequenceTexture({ profile, width: 16, height: 9 });
		expect(wide).toMatchObject({ prefix: "16-", startIndex: 9 });
		expect(
			selectSequenceTexture({ profile, width: 9, height: 16 })
		).toMatchObject({ prefix: "9-", startIndex: 16 });
	});
	it("requires verified material bytes for both LUT and underlay textures", async () => {
		const signal = new AbortController().signal;
		await Promise.all(
			["old-film-ii", "shimmer-iii"].map(async (kind) => {
				await expect(
					prepareSequenceMaterial({
						profile: preset({ kind }),
						width: 16,
						height: 9,
						signal,
					})
				).rejects.toThrow(/material/);
			})
		);
	});
	it("exposes separate filter and overlay controls while retaining the package limits", () => {
		expect(preset({ kind: "gold-shimmer" })).toMatchObject({
			slider: "effects_adjust_speed",
			secondarySlider: "effects_adjust_filter",
			extraControls: [
				{ key: "effects_adjust_background_animation", defaultValue: 1 },
			],
		});
		for (const profile of MATERIAL_SEQUENCES) {
			expect(
				SEQUENCE_PRESETS.filter(
					(item) =>
						item.kind === profile.kind || item.effectId === profile.effectId
				)
			).toEqual([profile]);
			const material = profile.lut ?? profile.underlay;
			expect(profile.size + (material?.size ?? 0)).toBeLessThan(
				15 * 1024 * 1024
			);
		}
	});
});
