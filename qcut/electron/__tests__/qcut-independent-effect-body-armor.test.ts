import { expect, it } from "vitest";
import { BODY_MOUNTS } from "../qcut-independent-effect/body-mount-presets.js";
import { armorMotion } from "../qcut-independent-effect/body-armor-motion.js";

function create() {
	const profile = BODY_MOUNTS.find((p) => p.layout === "arrows");
	if (!profile) throw new Error("Missing shoulder profile");
	return armorMotion({ profile, aspect: 2, values: [1 / 3] });
}

function person({ x }: { x: number }) {
	const points = Array.from({ length: 18 }, () => ({
		score: 0.1,
		x: 0.5,
		y: 0.5,
		valid: false,
	}));
	for (const i of [2, 5]) points[i] = { x, y: 0.7, score: 0.9, valid: true };
	return { points, rect: { x: 0, y: 0, width: 1, height: 1 } };
}

it("latches one shoulder and tracks the other in the second half of a shared arrow clip", () => {
	const m = create();
	m.update({ seconds: 0.2, pose: person({ x: 0.3 }) });
	expect(m.transform({ index: 3 })[0]).toBeCloseTo(0.4);
	expect(m.transform({ index: 4 })[2]).toBe(0);
	m.update({ seconds: 0.65, pose: person({ x: 0.7 }) });
	expect(m.transform({ index: 3 })[0]).toBeCloseTo(0.4);
	expect(m.transform({ index: 4 })[0]).toBeCloseTo(0.7);
	expect(m.transform({ index: 4 })[2]).toBeGreaterThan(0);
	expect(m.indices()[3]).toBe(15);
	m.update({ seconds: 0.92, pose: null });
	expect(m.transform({ index: 4 })[2]).toBe(0);
});

it("starts the face plane before the title and preserves the quiet interval before repeating", () => {
	const m = create();
	m.update({ seconds: 0.74, pose: null });
	expect(m.visible({ index: 0 })).toBe(true);
	expect(m.visible({ index: 1 })).toBe(false);
	m.update({ seconds: 1.2, pose: null });
	expect(m.indices().slice(0, 3)).toEqual([11, 10, 4]);
	m.update({ seconds: 3.5, pose: null });
	expect(m.visible({ index: 2 })).toBe(false);
	expect(m.visible({ index: 3 })).toBe(false);
	m.update({ seconds: 5.25, pose: null });
	expect(m.indices()[3]).toBe(5);
	expect(m.visible({ index: 3 })).toBe(true);
});
