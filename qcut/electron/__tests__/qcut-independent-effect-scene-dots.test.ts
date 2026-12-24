// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	effectControls,
	independentEffectLibrary,
} from "../qcut-independent-effect/profiles.js";
import { resolveEffectSettings } from "../qcut-independent-effect/frame.js";
import { SCENE_DOTS_PRESETS } from "../qcut-independent-effect/scene-dots-presets.js";
import { dotUniforms } from "../qcut-independent-effect/scene-dots.js";

const definition = SCENE_DOTS_PRESETS[0];
const controls = effectControls({ profile: definition });
const dimensions = { width: 1080, height: 1920 };
function settings({ numbers }: { numbers: number[] }) {
	const adjustValues = numbers.map((value, i) => ({
		key: controls[i].key,
		value,
	}));
	return resolveEffectSettings({ definition, ...dimensions, adjustValues });
}
describe("per-control effect bounds", () => {
	it("exposes the catalog ranges and preserves the normalized range for ordinary controls", () => {
		expect(controls.map((a) => [a.minimum, a.defaultValue, a.maximum])).toEqual(
			[
				[0.5, 1.55, 2],
				[0, 1, 1],
				[0.1, 1.4, 3],
				[0, 1, 1],
			]
		);
		const invalid = independentEffectLibrary().effects.flatMap((effect) =>
			effect.adjustParameters.filter(
				(p) => !(p.minimum <= p.defaultValue && p.defaultValue <= p.maximum)
			)
		);
		expect(invalid).toEqual([]);
	});
	it("keeps omitted dot values distinct from explicit catalog adjustments", () => {
		const defaults = settings({ numbers: [] });
		const explicit = settings({ numbers: controls.map((p) => p.defaultValue) });
		expect(
			dotUniforms({ ...dimensions, values: defaults.values })
		).toMatchObject({ uDensity: 1, uGlobalSize: 1, uAspectRatio: 9 / 16 });
		expect(
			dotUniforms({ ...dimensions, values: explicit.values })
		).toMatchObject({ uDensity: 1.55, uGlobalSize: 1.4 });
	});
	it("accepts both endpoints and preserves partial updates", () => {
		for (const numbers of [
			[0.5, 0, 0.1, 0],
			[2, 1, 3, 1],
			[1.2, 0.59, 1.3, 0.76],
		]) {
			expect(settings({ numbers }).values).toEqual(numbers);
		}
		expect(settings({ numbers: [1.5] }).values).toEqual([
			1.5,
			undefined,
			undefined,
			undefined,
		]);
	});
	it("rejects out-of-range, non-finite and duplicate keys before rendering", () => {
		for (const numbers of [
			[0.49],
			[2.01],
			[1, NaN],
			[1, 1, 0.09],
			[1, 1, 3.01],
			[1, 1, 1, Infinity],
			[1, 1, 1, 1.1],
		]) {
			expect(() => settings({ numbers })).toThrow("Invalid adjustment");
		}
		const gain = { key: definition.slider, value: 1 };
		expect(() =>
			resolveEffectSettings({
				...dimensions,
				definition,
				adjustValues: [gain, gain],
			})
		).toThrow();
		expect(() =>
			resolveEffectSettings({
				...dimensions,
				definition,
				adjustValues: [{ key: "constructor", value: 1 }],
			})
		).toThrow();
	});
});
