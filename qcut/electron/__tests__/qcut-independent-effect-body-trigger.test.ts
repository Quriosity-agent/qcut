// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TRIGGER_PROFILES } from "../qcut-independent-effect/body-trigger-presets.js";
import {
	triggerFinished,
	triggerMotion,
	type Trigger,
} from "../qcut-independent-effect/body-trigger-motion.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";
import {
	requiresBodyPose,
	requiresBodyCamera,
} from "../qcut-independent-effect/vision-capture.js";
import { openVisionSession } from "../qcut-independent-effect/vision-session.js";

const stubs = vi.hoisted(() => ({
	pose: vi.fn(),
	mask: vi.fn(),
	renderer: vi.fn(),
}));
vi.mock("../qcut-independent-effect/effect-pose.js", () => ({
	startPose: stubs.pose,
}));
vi.mock("../qcut-independent-filter/independent-skin-mask.js", () => ({
	startSkinWorker: stubs.mask,
}));
vi.mock("../qcut-independent-effect/portrait-material.js", () => ({
	openPortrait: stubs.renderer,
}));

function select({ layout }: { layout: Trigger["layout"] }) {
	const profile = TRIGGER_PROFILES.find((item) => item.layout === layout);
	if (!profile) throw new Error("Expected trigger profile");
	return profile;
}
function body({ score = 0.875, x = 0.25, y = 0.75 } = {}): BodyPose {
	return {
		rect: { x: 0, y: 0, width: 0.5, height: 0.75 },
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
	};
}
const settings = { aspect: 16 / 9, values: [1 / 3] };
const burst = select({ layout: "burst" });
const bubble = select({ layout: "bubbles-left" });
const strike = select({ layout: "strike" });
describe("body trigger inputs", () => {
	it.each(
		TRIGGER_PROFILES
	)("reserves only the models used by $name", (profile) => {
		expect(requiresBodyCamera({ profile })).toBe(false);
		expect(requiresBodyPose({ profile })).toBe(profile.layout !== "shock");
		expect(profile.requiresMatte).toBe(profile.layout !== "strike");
	});
	it.each([
		false,
		true,
	])("keeps the shake after the sprite and skips expired sequential work (forwardOnly=%s)", async (forwardOnly) => {
		const read = vi.fn(async () => null);
		const draw = vi.fn(async () => Buffer.alloc(16, 21));
		const close = vi.fn(async () => {});
		stubs.pose.mockReturnValue({ read, close });
		stubs.renderer.mockResolvedValue({ draw, close: vi.fn() });
		const controller = new AbortController();
		const session = openVisionSession({
			profile: strike,
			width: 2,
			height: 2,
			frameRate: 24,
			signal: controller.signal,
			initialFrame: "timeline",
			values: [1 / 3],
			forwardOnly,
		});
		const input = Buffer.alloc(16, 11);
		const active = { input, seconds: 1.1, duration: 3 };
		const tail = { ...active, seconds: 1.2 };
		try {
			expect(await session.draw(active)).toEqual(Buffer.alloc(16, 21));
			expect(await session.draw(tail)).toEqual(
				forwardOnly ? input : Buffer.alloc(16, 21)
			);
			expect(stubs.mask).not.toHaveBeenCalled();
			expect(draw).toHaveBeenCalledTimes(forwardOnly ? 1 : 2);
			expect(read).toHaveBeenCalledTimes(forwardOnly ? 1 : 2);
			await expect(
				session.draw({ ...tail, input: Buffer.alloc(1) })
			).rejects.toThrow("Invalid vision frame");
			controller.abort();
			await expect(session.draw(tail)).rejects.toThrow();
		} finally {
			await session.close();
		}
		expect(close).toHaveBeenCalledOnce();
	});
});

describe("body trigger sampling", () => {
	it.each([
		["burst", 1.8125],
		["shock", 0.90003600741435],
		["bubbles-left", 1.650066013593],
		["bubbles-right", 1.650066013593],
		["strike", 1.2],
	] as const)("ends %s after its last visible layer", (layout, end) => {
		const profile = select({ layout });
		for (const value of [0, 1 / 3, 1]) {
			const done = triggerFinished({ profile, values: [value] });
			const t = end / (0.5 + 1.5 * value);
			expect(done({ seconds: t - 0.000002 })).toBe(false);
			expect(done({ seconds: t + 0.000002 })).toBe(true);
		}
	});
	it("captures the knee only on entry and uses a strict confidence threshold", () => {
		const motion = triggerMotion({ ...settings, profile: bubble });
		const pose = body();
		motion.update({ seconds: 0.1, pose });
		const initial = motion.transform({ index: 0 });
		expect(initial[0]).toBeCloseTo(0.25 + 0.15 * settings.aspect, 9);
		expect(initial[1]).toBeCloseTo(1.05, 9);
		motion.update({ seconds: 0.3, pose: body({ x: 0.85 }) });
		expect(motion.transform({ index: 0 })).toEqual(initial);
		motion.update({ seconds: 1.7, pose: null });
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		motion.update({ seconds: 0.2, pose: body({ score: 0.5 }) });
		expect(motion.transform({ index: 0 }).slice(0, 2)).toEqual([0.5, 0.5]);
	});
	it("preserves each authored origin without a detected person", () => {
		const motion = triggerMotion({ ...settings, profile: burst });
		motion.update({ seconds: 0.85, pose: null });
		expect(motion.transform({ index: 0 })[0]).toBeCloseTo(
			0.5 + (0.00390625 * 8) / 9,
			9
		);
		expect(motion.transform({ index: 2 })[1]).toBeCloseTo(0.562890625, 9);
		expect(motion.indices()).toEqual([13, 3, 0]);
	});
	it("keeps the title locked while retargeting the opening burst", () => {
		const motion = triggerMotion({ ...settings, profile: burst });
		motion.update({ seconds: 0.1, pose: body({ score: 0.8 }) });
		expect(motion.transform({ index: 0 }).slice(0, 2)).toEqual([0.5, 0.5]);
		motion.update({ seconds: 0.8125, pose: body() });
		expect(motion.transform({ index: 2 })[2]).toBe(0);
		motion.update({ seconds: 0.9, pose: body() });
		expect(motion.transform({ index: 0 }).slice(0, 2)).toEqual([0.25, 0.5]);
		motion.update({ seconds: 1, pose: body({ x: 0.75 }) });
		expect(motion.transform({ index: 0 }).slice(0, 2)).toEqual([0.75, 0.5]);
		expect(motion.transform({ index: 2 }).slice(0, 2)).toEqual([0.25, 0.75]);
		motion.update({ seconds: 1.125, pose: null });
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		expect(motion.transform({ index: 1 })[2]).toBeGreaterThan(0);
	});
	it("uses the authored 30 Hz shake independently of sequence fps", () => {
		const motion = triggerMotion({ ...settings, profile: strike });
		motion.update({ seconds: 0.2, pose: body() });
		expect(motion.mix()).toEqual([1.2, 1]);
		motion.update({ seconds: 1.1, pose: null });
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		expect(motion.mix()).toEqual([1.13, 1]);
		motion.update({ seconds: 1.2, pose: null });
		expect(motion.mix()[1]).toBe(0);
	});
});
