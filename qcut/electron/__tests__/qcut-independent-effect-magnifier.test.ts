// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAGNIFIER_PRESETS } from "../qcut-independent-effect/magnifier-presets.js";
import {
	loadMagnifier,
	magnifierSettings,
} from "../qcut-independent-effect/magnifier.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";
import { resolveEffectSettings } from "../qcut-independent-effect/frame.js";

const resolution = { width: 144, height: 192 };
describe.each(MAGNIFIER_PRESETS)("screen material $name", (profile) => {
	function settings(adjust: Record<string, number> = {}) {
		const { values } = resolveEffectSettings({
			definition: profile,
			...resolution,
			adjustValues: Object.entries(adjust).map(([key, value]) => ({
				key: "effects_adjust_" + key,
				value,
			})),
		});
		return magnifierSettings({ profile, values, ...resolution });
	}
	it("retains material defaults until each individual control changes", () => {
		const untouched = settings();
		expect(untouched.uniforms).toEqual({
			...profile.initial,
			mouse_uv: [0, 0],
			iResolution: [144, 192],
		});
		const moved = settings({ horizontal_shift: 1, vertical_shift: 0 });
		expect(moved.uniforms).toEqual({
			...untouched.uniforms,
			mouse_uv: [0.5, -0.5],
		});
		expect(settings({ size: 0 }).uniforms.size).toBe(0);
		expect(settings({ size: 1 }).uniforms.size).toBe(profile.sizeFactor);
		expect(settings({ intensity: 0 }).uniforms.scale).toBe(1);
		expect(settings({ intensity: 1 }).uniforms.scale).toBe(2);
		expect(settings().uniforms).toEqual(untouched.uniforms);
	});
	it("advertises local support only for verified revisions", () => {
		const entry = (ids: string[]) =>
			independentEffectLibrary({ lumi: new Set(ids) }).effects.find(
				(item) => item.effectId === profile.effectId
			);
		expect(entry([])?.supported).toBe(false);
		expect(entry([profile.effectId])?.supported).toBe(true);
		for (const pin of [
			profile.fragment,
			...profile.textures,
			profile.kernel,
			profile.kernelVertex,
		]) {
			if (!pin) continue;
			expect(pin.file.split("/")).not.toContain("..");
			expect(pin.file.startsWith("AmazingFeature/")).toBe(true);
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
		}
	});
	it("stops before reading any private assets on cancellation", async () => {
		const controller = new AbortController();
		controller.abort(new Error("test cancellation"));
		await expect(
			loadMagnifier({
				profile,
				values: [],
				...resolution,
				signal: controller.signal,
			})
		).rejects.toThrow(/cancellation/);
	});
	if (profile.kernel)
		it("distinguishes initial blur from an explicit zero", () => {
			const dashed = profile.kind === "dashed";
			expect(settings()).toMatchObject({
				referenceSize: !dashed,
				diagonal: !dashed,
				radius: dashed ? 1.2 : 0.5,
			});
			expect(settings({ blur: 0 })).toMatchObject({
				radius: 0,
				diagonal: false,
			});
			expect(settings({ blur: 1 })).toMatchObject({
				radius: 2,
				diagonal: false,
			});
		});
});
