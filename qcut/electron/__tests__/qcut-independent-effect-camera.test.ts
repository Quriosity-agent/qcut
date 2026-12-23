// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { openCameraSession } from "../qcut-independent-effect/camera-session.js";
import * as host from "../qcut-independent-effect/lumi-host.js";
import { createLens } from "../qcut-independent-effect/lens.js";
import { createRewind } from "../qcut-independent-effect/rewind.js";
import { createTravel } from "../qcut-independent-effect/travel.js";
const width = 37;
const height = 19;
const input = Uint8Array.from(
	{ length: width * height * 4 },
	(_, i) => (i * 137 + 19) % 253
);
const defaults = { width, height, values: [], kind: "hex-lens" } as const;

describe("camera session selection", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});
	it("leaves the portable renderer available without a compiled helper", async () => {
		vi.spyOn(host, "lumiBinary").mockRejectedValue(new Error("No compiler"));
		await expect(
			openCameraSession({ ...defaults, signal: new AbortController().signal })
		).resolves.toBeNull();
	});
	it("does not open the host after cancellation", async () => {
		const load = vi.spyOn(host, "lumiBinary");
		const controller = new AbortController();
		controller.abort(new Error("cancelled"));
		await expect(
			openCameraSession({ ...defaults, signal: controller.signal })
		).rejects.toThrow(/cancelled/);
		expect(load).not.toHaveBeenCalled();
	});
});
describe.skipIf(process.platform !== "darwin")(
	"accelerated camera pixels",
	() => {
		const cases = [
			{ kind: "shake-view", values: [] },
			{ kind: "shake-view", values: [0.73, 0] },
			{ kind: "turn-view", values: [] },
			{ kind: "turn-view", values: [0.83] },
			{ kind: "spring-view", values: [] },
			{ kind: "spring-view", values: [0.42] },
			{ kind: "hex-lens", values: [] },
			{ kind: "hex-lens", values: [0.3, 0.72, 0.67, 1] },
			{ kind: "bubble-lens", values: [] },
			{ kind: "bubble-lens", values: [0.87, 1] },
			{ kind: "radial-push", values: [] },
			{ kind: "radial-push", values: [0.53] },
			{ kind: "ramp-view", values: [] },
			{ kind: "ramp-view", values: [0.84] },
			{ kind: "rewind-view", values: [] },
			{ kind: "rewind-view", values: [0.62] },
		] as const;
		it.each(cases)("preserves RGB, alpha and random seeks in $kind", async ({
			kind,
			values,
		}) => {
			const settings = { width, height, values };
			const render =
				kind === "rewind-view"
					? createRewind(settings)
					: kind !== "hex-lens" && kind !== "bubble-lens"
						? createTravel({ ...settings, kind })
						: createLens({ ...settings, kind });
			const controller = new AbortController();
			const session = await openCameraSession({
				...settings,
				kind,
				signal: controller.signal,
			});
			if (!session) throw new Error("Expected a compiled camera host.");
			const sample = { input, duration: 2, seconds: 0.241 };
			try {
				const args = [
					0.241, 0.885, 1.121, 1.93, 0.62, 0.684, 1.281, 1.448, 1.951, 2.151,
					2.91, 25, 55, 0.241,
				].map((seconds) => ({
					...sample,
					seconds,
				}));
				const draws = args.reduce<Promise<void>>(async (prev, frame) => {
					await prev;
					const out = await session.draw(frame);
					expect(Buffer.compare(out, render(frame))).toBe(0);
				}, Promise.resolve());
				await draws;
				await expect(session.draw({ ...sample, seconds: NaN })).rejects.toThrow(
					/frame/
				);
				await expect(
					session.draw({ ...sample, input: input.subarray(1) })
				).rejects.toThrow(/length/);
				controller.abort();
				await expect(session.draw(sample)).rejects.toThrow();
			} finally {
				await session.close();
			}
		}, 60000);
	}
);

describe.skipIf(process.platform !== "darwin")("turn shutter coverage", () => {
	it.each([
		{ width: 173, height: 97 },
		{ width: 256, height: 256 },
		{ width: 317, height: 43 },
		{ width: 91, height: 157 },
		{ width: 1, height: 17 },
		{ width: 21, height: 1 },
	])("keeps edge taps and changing alpha at $width × $height", async ({
		width,
		height,
	}) => {
		const settings = { width, height, kind: "turn-view", values: [] } as const;
		const render = createTravel(settings);
		const controller = new AbortController();
		const session = await openCameraSession({
			...settings,
			signal: controller.signal,
		});
		if (!session) throw new Error("Expected a compiled camera host.");
		try {
			const indices = [
				0, 40, 43, 51, 52, 47, 49, 45, 68, 43, 757, 1176, 2457, 3001, 0,
			];
			await indices.reduce<Promise<void>>(async (prev, index) => {
				await prev;
				const input = Uint8Array.from({ length: width * height * 4 }, (_, k) =>
					k % 4 === 3
						? (k * 23 + index) % 256
						: 255 * (((k * 101 + index * 41) >> 4) & 1)
				);
				const frame = { input, seconds: index / 24, duration: 142 };
				expect(Buffer.compare(await session.draw(frame), render(frame))).toBe(
					0
				);
			}, Promise.resolve());
		} finally {
			await session.close();
		}
	}, 60000);
});
