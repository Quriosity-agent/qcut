// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import {
	independentEffectLibrary,
	independentEffectProfile,
} from "../qcut-independent-effect/profiles.js";
import { createIndependentEffectFrame } from "../qcut-independent-effect/frame.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { discoverIndependentEffects } from "../qcut-independent-effect/vignette-asset.js";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

const { categories, effects } = independentEffectLibrary();
describe("versioned effect discovery", () => {
	it("keeps video assets and color ramps opt-in without affecting built-ins", () => {
		expect(effects.length).toBe(1010);
		expect(new Set(effects.map((item) => item.effectId)).size).toBe(
			effects.length
		);
		expect(effects.filter((item) => item.supported)).toHaveLength(74);
		expect(effects.filter((item) => item.access === "vip")).toHaveLength(632);
		for (const item of effects) {
			expect(item.installed).toBe(item.supported);
			expect(item.requiresAlgorithm).toBe(false);
			expect(
				item.categoryIds.every((id) =>
					categories.some(
						(category) => category.id === id && category.panel === item.panel
					)
				)
			).toBe(true);
			expect(() =>
				independentEffectProfile({ ...item, packageHash: "mismatch" })
			).toThrow(/Unsupported/);
		}
	});
	it("resolves each catalog entry and keeps its controls usable by key", () => {
		for (const effect of effects) {
			const { effectId, resourceId, packageHash, name, adjustParameters } =
				effect;
			const profile = independentEffectProfile(effect);
			expect(profile).toMatchObject({
				effectId,
				resourceId,
				packageHash,
				name,
			});
			const keys = new Set(adjustParameters.map(({ key }) => key));
			expect(keys.size, name).toBe(adjustParameters.length);
			for (const { key, minimum, maximum, defaultValue } of adjustParameters) {
				expect(defaultValue, name + " " + key).toBeGreaterThanOrEqual(minimum);
				expect(defaultValue, name + " " + key).toBeLessThanOrEqual(maximum);
			}
		}
	});
	it.each([
		{ effectId: "7399496114153590050", category: "7730", panel: "effects2" },
		{ effectId: "7399492311949774132", category: "7729", panel: "effects2" },
		{ effectId: "7399498915533294863", category: "32026", panel: "face-prop" },
		{ effectId: "7399498147824667904", category: "34203", panel: "face-prop" },
		{ effectId: "7399498090287254784", category: "34204", panel: "face-prop" },
	])("places $effectId in the catalog panel and category", ({
		effectId,
		category,
		panel,
	}) => {
		expect(
			effects.find((effect) => effect.effectId === effectId)
		).toMatchObject({
			panel,
			categoryIds: [category],
		});
	});
	it("uses the native focus duration and split-screen panel", () => {
		expect(
			effects.find(({ name }) => name === "变清晰")?.defaultDurationMs
		).toBe(1470);
		expect(effects.find(({ name }) => name === "多彩四宫格")).toMatchObject({
			categoryIds: ["7733"],
			panel: "effects2",
		});
		expect(categories.find(({ id }) => id === "7733")?.name).toBe("分屏");
	});
	it("does not mark an equal-size unverified plate as installed", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "effect-plate-"));
		vi.stubEnv("QCUT_JIANYING_EFFECT_MANAGED_PACKAGE_ROOT", root);
		try {
			const first = PLATE_PRESETS[0];
			const directory = path.join(
				root,
				first.effectId,
				first.packageHash,
				"AmazingFeature",
				"resource",
				"video"
			);
			await mkdir(directory, { recursive: true });
			await writeFile(
				path.join(directory, first.filename),
				Buffer.alloc(first.size)
			);
			const library = await discoverIndependentEffects();
			expect(
				library.effects.find((item) => item.effectId === first.effectId)
			).toMatchObject({
				access: "vip",
				supported: false,
				downloadable: false,
				installed: false,
			});
		} finally {
			vi.unstubAllEnvs();
			await rm(root, { recursive: true, force: true });
		}
	});
	it("renders every stand-alone built-in without mutating the input", () => {
		const width = 32,
			height = 24;
		const input = Uint8Array.from(
			{ length: width * height * 4 },
			(_, i) => i % 256
		);
		const saved = input.slice();
		for (const definition of effects.filter((item) => item.supported)) {
			const draw = createIndependentEffectFrame({ definition, width, height });
			const result = draw({ input, seconds: 0.6, duration: 2 });
			expect(result.length).toBe(input.length);
			expect(input).toEqual(saved);
			expect(() => draw({ input: input.slice(4) })).toThrow();
		}
	});
	it("binds sliders by key and rejects duplicates or invalid values", () => {
		const definition = effects.find((item) => item.name === "镜头变焦");
		if (!definition) throw new Error("Missing zoom");
		const request = { definition, width: 12, height: 8 };
		const input = Uint8Array.from({ length: 384 }, (_, index) => index % 256);
		const a = { key: "effects_adjust_range", value: 0.9 };
		const b = { key: "effects_adjust_speed", value: 0.2 };
		const draw = (adjustValues: (typeof a)[]) =>
			createIndependentEffectFrame({ ...request, adjustValues })({
				input,
				seconds: 1.5,
			});
		expect(draw([a, b])).toEqual(draw([b, a]));
		expect(draw([a])).not.toEqual(draw([]));
		for (const bad of [
			[a, a],
			[{ ...b, value: NaN }],
			[{ ...a, key: "unknown" }],
			[{ ...b, value: 1.01 }],
		])
			expect(() => draw(bad)).toThrow(/Invalid adjustment/);
	});
});
