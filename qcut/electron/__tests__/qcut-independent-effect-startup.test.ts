// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	independentEffectLibrary,
	independentEffectProfile,
} from "../qcut-independent-effect/profiles.js";
import { resolveEffectSettings } from "../qcut-independent-effect/frame.js";

const kinds = new Set([
	"triptych",
	"ramped-wipe",
	"slide-strip",
	"retro-blue",
	"static-fault",
	"spectrum-phantom",
]);
const definitions = independentEffectLibrary().effects.filter((definition) =>
	kinds.has(independentEffectProfile(definition).kind)
);

describe("untouched effect controls", () => {
	it("keeps the startup probes mapped to the catalog", () => {
		expect(
			new Set(
				definitions.map(
					(definition) => independentEffectProfile(definition).kind
				)
			)
		).toEqual(kinds);
	});
	it.each(
		definitions
	)("preserves unset controls in $name until the user sends a value", (definition) => {
		const settings = { width: 320, height: 180, definition };
		const controls = definition.adjustParameters;
		const start = resolveEffectSettings(settings);
		expect(controls.length).toBeGreaterThan(0);
		expect(start.values).toEqual(controls.map(() => undefined));
		expect(start.amount).toBe(controls[0].defaultValue);
		for (const { key, defaultValue: value } of controls) {
			const { values } = resolveEffectSettings({
				...settings,
				adjustValues: [{ key, value }],
			});
			expect(values).toEqual(
				controls.map((control) => (control.key === key ? value : undefined))
			);
		}
	});
});
