// @vitest-environment node
import { expect, describe, it } from "vitest";
import { textureCache } from "../qcut-independent-effect/texture-cache.js";

describe("shared sparse RGBA frame budget", () => {
	it("preserves nonempty pixels including RGB at zero opacity and row gaps", () => {
		const budget = { available: 4096 };
		const cache = textureCache({ width: 32, height: 8, budget });
		const frame = Buffer.alloc(32 * 8 * 4);
		frame.set([11, 0, 0, 0], 0);
		frame.set([3, 5, 9, 110], 144);
		frame.set([13, 7, 6, 255], 216);
		frame.set([22, 5, 17, 1], frame.length - 4);
		cache.store({ index: 5, frame });
		expect(cache.restore({ index: 5 })).toEqual(frame);
		expect(budget.available).toBe(4096 - 8 * 8 - 8 - (216 + 4 - 144));
		const after = budget.available;
		cache.store({ index: 5, frame });
		expect(budget.available).toBe(after);
		expect(cache.restore({ index: 0 })).toBeUndefined();
	});
	it("stores empty rows without retaining a full texture", () => {
		const budget = { available: 16 };
		const cache = textureCache({ width: 640, height: 2, budget });
		const frame = Buffer.alloc(640 * 8);
		cache.store({ index: 0, frame });
		expect(cache.restore({ index: 0 })).toEqual(frame);
		expect(budget.available).toBe(0);
		expect(() => cache.store({ index: 1, frame: Buffer.alloc(1) })).toThrow(
			/frame size/
		);
	});
	it("retains dense input by reference and shares the allocation cap across strips", () => {
		const budget = { available: 96 };
		const a = textureCache({ width: 8, height: 2, budget });
		const b = textureCache({ width: 16, height: 2, budget });
		const frame = Buffer.alloc(64, 255);
		a.store({ index: 0, frame });
		b.store({ index: 0, frame: Buffer.alloc(128) });
		b.store({ index: 1, frame: Buffer.alloc(128) });
		a.store({ index: 1, frame });
		expect(budget.available).toBe(0);
		expect(a.restore({ index: 0 })).toBe(frame);
		expect(a.restore({ index: 1 })).toBeUndefined();
		expect(b.restore({ index: 1 })).toEqual(Buffer.alloc(128));
	});
	it("restores a complete cycle in shuffled order without stale edges", () => {
		const budget = { available: 32768 };
		const cache = textureCache({ width: 128, height: 32, budget });
		const frames = Array.from({ length: 30 }, (_, i) => {
			const frame = Buffer.alloc(128 * 32 * 4);
			frame.fill(i + 1, (i + 1) * 512 + 48, (i + 1) * 512 + 112);
			cache.store({ index: i, frame });
			return frame;
		});
		for (const index of [29, 0, 15, 7, 29, 0, 13, 27, 20]) {
			expect(cache.restore({ index })?.equals(frames[index])).toBe(true);
		}
		expect(budget.available).toBe(32768 - 30 * (32 * 8 + 64));
	});
});
