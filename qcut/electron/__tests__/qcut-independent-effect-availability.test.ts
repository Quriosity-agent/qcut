import { describe, expect, test, vi } from "vitest";
import {
	checkProfiles,
	selectedProfiles,
} from "../qcut-independent-effect/availability";
import { discoverIndependentEffects } from "../qcut-independent-effect/vignette-asset";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles";

const profiles = Array.from({ length: 25 }, (_, index) => ({
	effectId: String(index),
}));

describe("independent material inspection", () => {
	test("skips unselected packages and can return a key shared by several looks", async () => {
		const check = vi.fn(
			async ({ profile }: { profile: { effectId: string } }) =>
				profile.effectId === "12" ? undefined : "ramp"
		);
		const selection = { effectIds: new Set(["9", "12", "20", "invalid"]) };
		const found = await checkProfiles({ profiles, selection, check });
		expect(check.mock.calls.map(([{ profile }]) => profile.effectId)).toEqual([
			"9",
			"12",
			"20",
		]);
		expect(found).toEqual(new Set(["ramp"]));
		expect(selectedProfiles({ profiles, selection: {} })).toBe(profiles);
		expect(
			selectedProfiles({ profiles, selection: { effectIds: new Set() } })
		).toEqual([]);
	});
	test("caps simultaneous material checks even when listing the entire library", async () => {
		let active = 0;
		let peak = 0;
		const found = await checkProfiles({
			profiles,
			selection: {},
			check: async ({ profile }) => {
				active++;
				peak = Math.max(active, peak);
				await Promise.resolve();
				active--;
				return profile.effectId;
			},
		});
		expect(peak).toBe(4);
		expect([...found]).toEqual(profiles.map(({ effectId }) => effectId));
	});
	test("stops scheduling files when cancelled and never reports partial availability", async () => {
		const controller = new AbortController();
		const reason = new Error("stopped by caller");
		const check = vi.fn(async () => {
			controller.abort(reason);
			return "ready";
		});
		await expect(
			checkProfiles({
				profiles,
				selection: { signal: controller.signal },
				check,
			})
		).rejects.toBe(reason);
		expect(check).toHaveBeenCalledTimes(1);
		await expect(
			discoverIndependentEffects({ signal: controller.signal })
		).rejects.toBe(reason);
	});
	test("scoped discovery follows catalog order and preserves category metadata", async () => {
		const library = independentEffectLibrary();
		const builtins = library.effects
			.filter(({ supported }) => supported)
			.slice(0, 2);
		expect(builtins).toHaveLength(2);
		const ids = builtins.map(({ effectId }) => effectId);
		const result = await discoverIndependentEffects({
			effectIds: new Set(["missing", ...ids.reverse()]),
		});
		expect(result.effects).toEqual(builtins);
		expect(result.categories).toEqual(library.categories);
		expect(
			(await discoverIndependentEffects({ effectIds: new Set() })).effects
		).toEqual([]);
	});
});
