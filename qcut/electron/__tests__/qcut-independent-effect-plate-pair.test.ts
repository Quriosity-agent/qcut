// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { openPlatePair } from "../qcut-independent-effect/plate-pair.js";
import { compositePlate } from "../qcut-independent-effect/plate.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";

function mockReader({
	add = 1,
	fail = false,
}: {
	add?: number;
	fail?: boolean;
} = {}) {
	return vi.fn(({ active }: { active: AbortSignal }) => ({
		completion: new Promise<void>((resolve) =>
			active.addEventListener("abort", () => resolve(), { once: true })
		),
		draw: vi.fn(async ({ input }: { input: Uint8Array; seconds: number }) => {
			if (fail) throw new Error("decode failed");
			return Uint8Array.from(input, (v) => v + add);
		}),
	}));
}
describe("paired video textures", () => {
	it("composites in order and propagates cancellation to both readers", async () => {
		const ac = new AbortController();
		const openBehind = mockReader({ add: 10 }),
			openFront = mockReader();
		const session = openPlatePair({ active: ac.signal, openBehind, openFront });
		const result = await session.draw({
			input: Uint8Array.of(5),
			seconds: 0.5,
		});
		expect([...result]).toEqual([16]);
		expect(openFront.mock.results[0].value.draw).toHaveBeenCalledWith({
			input: Uint8Array.of(15),
			seconds: 0.5,
		});
		ac.abort();
		await session.completion;
		expect(openBehind.mock.calls[0][0].active.aborted).toBe(true);
		expect(openFront.mock.calls[0][0].active.aborted).toBe(true);
	});
	it("unwinds an already opened reader when the second spawn fails", () => {
		const openBehind = mockReader();
		const openFront = () => {
			throw new Error("spawn failed");
		};
		expect(() =>
			openPlatePair({
				active: new AbortController().signal,
				openBehind,
				openFront,
			})
		).toThrow("spawn failed");
		expect(openBehind.mock.calls[0][0].active.aborted).toBe(true);
	});
	it("does not start a decoder for an already cancelled request", () => {
		const ac = new AbortController();
		ac.abort();
		const open = mockReader();
		expect(() =>
			openPlatePair({ active: ac.signal, openBehind: open, openFront: open })
		).toThrow();
		expect(open).not.toHaveBeenCalled();
	});
	it.each([
		true,
		false,
	])("closes both readers if either stream fails (rear %s)", async (behindFails) => {
		const session = openPlatePair({
			active: new AbortController().signal,
			openBehind: mockReader({ fail: behindFails }),
			openFront: mockReader({ fail: !behindFails }),
		});
		await expect(
			session.draw({ input: new Uint8Array(4), seconds: 0 })
		).rejects.toThrow("decode failed");
		await session.completion;
	});
	it("uses multiply without changing coverage for the ink layer", () => {
		const input = Uint8Array.of(100, 50, 120, 49);
		const out = compositePlate({
			input,
			plate: Uint8Array.of(0, 255, 128, 255),
			packed: false,
			opacity: 1,
			blend: "multiply",
		});
		expect([...out]).toEqual([0, 50, 60, 49]);
	});
	it("letterboxes square chat textures within landscape frames", () => {
		const f = createPlateSampler({
			width: 8,
			height: 4,
			textureWidth: 4,
			textureHeight: 4,
			packed: false,
			fit: true,
			layout: "frame",
		});
		const frame = f({ yuv: new Uint8Array(24).fill(128) });
		expect(frame[3]).toEqual(0);
		expect(frame[11]).toEqual(255);
	});
	it("keeps the crane and dust loops separate", () => {
		const crane = PLATE_PRESETS.find((p) => p.kind === "lucky-crane");
		expect(crane?.behind?.frames).toBe(50);
		expect(crane?.frames).toBe(75);
	});
});
