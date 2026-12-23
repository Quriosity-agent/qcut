// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	seekSettings,
	openSeekSession,
} from "../qcut-independent-effect/seek-material.js";
import {
	SEEK_PRESETS,
	type SeekPreset,
} from "../qcut-independent-effect/seek-presets.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

function material({
	kind,
	values = [],
	width = 128,
	height = 72,
}: {
	kind: SeekPreset["kind"];
	values?: (number | undefined)[];
	width?: number;
	height?: number;
}) {
	const profile = SEEK_PRESETS.find((p) => p.kind === kind);
	if (!profile) throw new Error("Missing seek preset");
	return seekSettings({ profile, values, width, height });
}
describe("seek material mapping", () => {
	it("follows the native 3 fps LUT clock across wrap and backward seeks", () => {
		const { clock } = material({ kind: "flash" });
		const frames = [0, 4, 5, 9, 13, 17, 1].map(
			(j) => clock({ seconds: j / 12, duration: 4 }).progress
		);
		expect(frames).toEqual([0, 0, 1, 2, 3, 0, 0]);
	});
	it("keeps pulse controls independent of the one second clock", () => {
		const { uniforms, clock } = material({
			kind: "pulse",
			values: [0, 1, 0, 1],
		});
		expect(uniforms).toMatchObject({
			lightIns: 1,
			scale: 0.75,
			shakeMask: 0.5,
			filterHow: 0,
		});
		expect(clock({ seconds: 4.25, duration: 6 }).progress).toBe(0.25);
	});
	it("uses a minimum clip duration for duotone and honors a zero speed", () => {
		const { clock } = material({ kind: "duotone" });
		expect(clock({ seconds: 1.5, duration: 2 }).progress).toBeCloseTo(1);
		expect(clock({ seconds: 1.5, duration: 6 }).progress).toBeCloseTo(0.5);
		expect(
			material({ kind: "duotone", values: [0, 0, 0] }).clock({
				seconds: 1.5,
				duration: 4,
			}).progress
		).toBe(0);
	});
	it("does not substitute the slider midpoint for the initial season speed", () => {
		const at = { seconds: 1, duration: 3 };
		expect(material({ kind: "season" }).clock(at).progress).toBe(0.5);
		expect(material({ kind: "season", values: [0] }).clock(at).progress).toBe(
			0.3
		);
		expect(
			material({ kind: "season", values: [0.5] }).clock(at).progress
		).toBeCloseTo(0.9);
	});
	it("uses authored crack anchors for landscape and nearest portrait ratios", () => {
		for (const [width, height, x, angle] of [
			[16, 9, 0.5, 8],
			[10, 10, 0.55, 10.5],
			[3, 4, 0.49, 9.1],
			[9, 16, 0.6, 9],
			[9, 19, 0.53, 7],
		]) {
			const { uniforms, clock } = material({ kind: "crack", width, height });
			expect(uniforms.pointX).toBe(x);
			expect(clock({ seconds: 2, duration: 3 }).progress).toBe(angle);
		}
	});
	it("keeps frost opacity at the original value until a texture event", () => {
		expect(material({ kind: "frost" }).uniforms.alphaFactor).toBe(1);
		expect(material({ kind: "frost", values: [0] }).uniforms.alphaFactor).toBe(
			0.01
		);
	});
});
describe.each(SEEK_PRESETS)("verified seek material $kind", (profile) => {
	it("requires a verified installation and exact material pins", () => {
		const entry = (lumi: Set<string>) =>
			independentEffectLibrary({ lumi }).effects.find(
				(e) => e.effectId === profile.effectId
			);
		expect(entry(new Set())?.installed).toBe(false);
		expect(entry(new Set([profile.effectId]))?.installed).toBe(true);
		for (const p of [profile.fragment, ...profile.textures]) {
			expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(p.file.split("/")).not.toContain("..");
			expect(p.size).toBeGreaterThan(0);
		}
	});
	it("cancels before starting a decoder interleaved with another request", async () => {
		const signal = AbortSignal.abort(new Error("cancelled"));
		await expect(
			openSeekSession({ profile, width: 16, height: 9, values: [], signal })
		).rejects.toThrow("cancelled");
	});
});
