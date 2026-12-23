// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	createSequenceBlend,
	selectSequenceTexture,
	sequenceFrameIndex,
} from "../qcut-independent-effect/sequence.js";
import { TIMED_SEQUENCES } from "../qcut-independent-effect/timed-sequences.js";
import { ripple } from "../qcut-independent-effect/sequence-ripple.js";

function preset({ kind }: { kind: string }) {
	const record = TIMED_SEQUENCES.find((p) => p.kind === kind);
	if (!record) throw new Error("Missing timed profile");
	return record;
}
describe("timed effect sequences", () => {
	it("selects the nearest authored aspect and uses its PNG dimensions", () => {
		const profile = preset({ kind: "new-year-scrolls" });
		for (const [width, height, prefix] of [
			[16, 9, "16_"],
			[1, 1, "11_"],
			[3, 4, "9_"],
			[4, 3, "11_"],
		] as const) {
			const variant = selectSequenceTexture({ profile, width, height });
			expect(variant.prefix).toBe(prefix);
			expect(variant.size).toBeGreaterThan(0);
			expect(variant.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it("clips a scaled overlay at the content boundary and treats zero as hidden", () => {
		const width = 4,
			height = 4;
		const profile = {
			...preset({ kind: "new-year-scrolls" }),
			textureWidth: 1,
			textureHeight: 1,
		};
		const input = new Uint8Array(64).fill(15),
			frame = Uint8Array.of(255, 255, 255, 255);
		const draw = (zoom: number) =>
			createSequenceBlend({ profile, width, height, zoom })({ input, frame });
		expect(draw(0)).toEqual(input);
		expect(draw(0.5)[0]).toBe(15);
		expect(draw(0.5)[20]).toBe(255);
		expect(draw(0.5)[23]).toBe(15);
		expect(draw(2)[0]).toBe(255);
		expect(() => draw(Number.NaN)).toThrow();
		expect(input[20]).toBe(15);
	});
	it("uses a bounded upper sprite without smearing the last row", () => {
		const profile = {
			...preset({ kind: "cheers" }),
			textureWidth: 2,
			textureHeight: 1,
		};
		const input = new Uint8Array(64).fill(25),
			frame = new Uint8Array(8).fill(255);
		const out = createSequenceBlend({ profile, width: 4, height: 4 })({
			input,
			frame,
		});
		expect(out[4]).toBe(255);
		expect(out[60]).toBe(25);
	});
	it("keeps both shock layers on the final atlas frame", () => {
		const profile = preset({ kind: "shock-wave" });
		expect(profile.overlay?.sha256).not.toBe(profile.sha256);
		expect(sequenceFrameIndex({ profile, seconds: 8 })).toBe(
			profile.frames - 1
		);
		const overlay = {
			...profile,
			blend: "overlay" as const,
			textureWidth: 1,
			textureHeight: 1,
		};
		const blend = createSequenceBlend({
			profile: overlay,
			width: 1,
			height: 1,
		});
		expect([
			...blend({
				input: Uint8Array.of(50, 170, 245, 29),
				frame: Uint8Array.of(255, 0, 255, 255),
			}),
		]).toEqual([100, 85, 255, 29]);
	});
	it("applies ripple after compositing without mutating the source or alpha", () => {
		const width = 24,
			height = 16;
		const input = Uint8Array.from(
			{ length: width * height * 4 },
			(_, i) => (i * 7) % 256
		);
		const copy = input.slice();
		const draw = (time: number) => ripple({ width, height, time, input });
		expect(draw(0)).toEqual(input);
		const out = draw(0.3);
		expect(out).not.toEqual(input);
		expect(out[0]).toBe(input[0]);
		expect(out.filter((_, i) => i % 4 === 3)).toEqual(
			input.filter((_, i) => i % 4 === 3)
		);
		expect(draw(10)).toEqual(input);
		expect(input).toEqual(copy);
	});
	it("seeks staggered layers independently and holds their tails before looping", () => {
		const profile = preset({ kind: "party-sparkles" });
		const foreground = { ...profile, ...profile.overlay };
		const pair = (seconds: number, value?: number) =>
			[profile, foreground].map((layer) =>
				sequenceFrameIndex({ profile: layer, seconds, value })
			);
		expect(pair(0)).toEqual([0, 3]);
		expect(pair(0.5)).toEqual([10, 18]);
		expect(pair(1.32)).toEqual([25, 38]);
		expect(pair(1.4)).toEqual([0, 3]);
		expect(pair(0.25, 1)).toEqual(pair(0.5));
		expect(pair(1, 0)).toEqual(pair(0.5));
	});
});
