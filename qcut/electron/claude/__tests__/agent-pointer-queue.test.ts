import { describe, expect, it, vi } from "vitest";
import { createPointerHarness } from "./agent-pointer-harness.js";

describe("named pointers", () => {
	it("animates refs and coordinates together without dispatching input", async () => {
		const { controller, visualStates, inputEvents, debuggerCommands, focus } =
			createPointerHarness();
		const states = await controller.swarm({
			durationMs: 60,
			pointers: [
				{ pointerId: "A", ref: "@e12" },
				{ pointerId: "B", x: 80, y: 120 },
			],
		});
		expect(states).toMatchObject([
			{ pointerId: "A", x: 240, y: 180, colorIndex: 0 },
			{ pointerId: "B", x: 80, y: 120, colorIndex: 1 },
		]);
		expect(visualStates.map(({ pointerId }) => pointerId)).toEqual([
			"A",
			"B",
			"A",
			"B",
			"A",
			"B",
			"A",
			"B",
		]);
		expect(controller.getState().visible).toBe(false);
		expect(inputEvents).toEqual([]);
		expect(debuggerCommands).toEqual([]);
		expect(focus).not.toHaveBeenCalled();
		await controller.hide();
	});
	it("keeps the original formation after an invalid destination", async () => {
		const { controller, visualStates } = createPointerHarness();
		const first = { pointerId: "one", x: 10, y: 20 };
		await controller.swarm({ durationMs: 0, pointers: [first] });
		await expect(
			controller.swarm({
				pointers: [
					{ ...first, x: 90 },
					{ pointerId: "two", x: -10, y: 100 },
				],
			})
		).rejects.toThrow();
		expect(visualStates).toHaveLength(1);
		expect(controller.getState(first)).toMatchObject(first);
		expect(controller.getState({ pointerId: "two" }).visible).toBe(false);
		await controller.hide();
	});
	it("reclaims slots on failed first input and individual hide", async () => {
		const { controller } = createPointerHarness();
		const pointers = Array.from({ length: 12 }, (_, i) => ({
			pointerId: String(i),
			x: i + 30,
			y: 20,
		}));
		await expect(
			controller.move({ pointerId: "invalid", x: 2000, y: 40 })
		).rejects.toThrow();
		await controller.swarm({ pointers, durationMs: 0 });
		const next = { pointerId: "next", x: 87, y: 42 };
		await expect(controller.move(next)).rejects.toThrow(/12 pointers/);
		await controller.hide({ pointerId: "3" });
		await controller.move(next);
		expect(controller.getState(next)).toMatchObject({ ...next, colorIndex: 3 });
		expect(controller.getState({ pointerId: "3" }).visible).toBe(false);
		expect(controller.getState(pointers[0])).toMatchObject(pointers[0]);
		await controller.hide();
		expect(controller.getState(next).visible).toBe(false);
	});
	it("serializes real input and preserves the unnamed cursor", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await controller.move({ x: 70, y: 90 });
		const first = { pointerId: "A", x: 140, y: 200 };
		const second = { pointerId: "B", x: 240, y: 290 };
		await Promise.all([controller.click(first), controller.click(second)]);
		expect(
			debuggerCommands
				.filter(({ params }) => params?.type !== "mouseMoved")
				.map(({ params }) => [params?.type, params?.x])
		).toEqual([
			["mousePressed", 140],
			["mouseReleased", 140],
			["mousePressed", 240],
			["mouseReleased", 240],
		]);
		expect(controller.getState(first)).toMatchObject({ ...first, pulseId: 1 });
		expect(controller.getState(second)).toMatchObject({
			...second,
			pulseId: 1,
		});
		await controller.hide(first);
		expect(controller.getState()).toMatchObject({
			x: 70,
			y: 90,
			visible: true,
		});
		expect(controller.getState(second).visible).toBe(true);
		expect(controller.getRecordingState()).toMatchObject(second);
		await controller.hide(second);
		expect(controller.getRecordingState()).toMatchObject({ x: 70, y: 90 });
		await controller.hide();
	});
});

describe("named pointer recovery", () => {
	it.each([
		true,
		false,
	])("switches the recording pointer only on a successful wheel dispatch (reject=%s)", async (rejectWheel) => {
		const { controller } = createPointerHarness({ rejectWheel });
		const a = { pointerId: "A", x: 20, y: 30 };
		const b = { pointerId: "B", x: 210, y: 120 };
		await controller.move(a);
		await controller.swarm({ pointers: [b], durationMs: 0 });
		const wheel = controller.scroll({ pointerId: "B", deltaY: 80 });
		if (rejectWheel) await expect(wheel).rejects.toThrow("wheel rejected");
		else await expect(wheel).resolves.toMatchObject(b);
		expect(controller.getRecordingState()).toMatchObject(rejectWheel ? a : b);
		await controller.hide();
	});
	it("retains the recording cursor when an existing or new target fails before input", async () => {
		const { controller } = createPointerHarness();
		await controller.swarm({
			durationMs: 0,
			pointers: [{ pointerId: "B", x: 20, y: 10 }],
		});
		const valid = { pointerId: "A", x: 230, y: 300 };
		await controller.move(valid);
		await expect(
			controller.move({ pointerId: "B", x: -1, y: 10 })
		).rejects.toThrow();
		expect(controller.getRecordingState()).toMatchObject(valid);
		await expect(
			controller.move({ pointerId: "C", x: -1, y: 10 })
		).rejects.toThrow();
		expect(controller.getRecordingState()).toMatchObject(valid);
		await controller.hide();
	});
	it("retires a failed click even when the next action uses another cursor", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget } = createPointerHarness();
			resolveRef.mockResolvedValueOnce({ ...resolvedTarget, disabled: true });
			await expect(
				controller.click({ pointerId: "A", ref: "@e12" })
			).rejects.toThrow("disabled");
			await controller.click({ pointerId: "B", x: 5, y: 10 });
			await vi.advanceTimersByTimeAsync(1000);
			expect(controller.getState({ pointerId: "A" })).toMatchObject({
				active: false,
				action: "idle",
				pressed: false,
			});
			expect(controller.getState({ pointerId: "B" })).toMatchObject({
				active: false,
				action: "idle",
			});
		} finally {
			vi.useRealTimers();
		}
	});
	it("reports a closed window during a formation", async () => {
		let close = () => {};
		const { controller, destroy } = createPointerHarness({
			sleep: async () => close(),
		});
		close = destroy;
		await expect(
			controller.swarm({
				durationMs: 100,
				pointers: [{ pointerId: "A", x: 50, y: 60 }],
			})
		).rejects.toMatchObject({ statusCode: 503 });
	});
	it("drops a queued click after its request expires and accepts fresh input", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(15_001);
				},
			});
			const first = controller.swarm({
				durationMs: 20,
				pointers: [{ pointerId: "A", x: 20, y: 30 }],
			});
			const expired = controller.click({ pointerId: "B", x: 10, y: 20 });
			await first;
			await expect(expired).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands).toHaveLength(0);
			await controller.move({ pointerId: "B", x: 100, y: 40 });
			expect(controller.getRecordingState()).toMatchObject({
				pointerId: "B",
				x: 100,
			});
			await controller.hide();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("original input deadline", () => {
	it("rejects pointer and keyboard requests delayed by IPC or a busy queue", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands, inputEvents, focus } =
				createPointerHarness({
					sleep: async () => {
						vi.advanceTimersByTime(500);
					},
				});
			const deadline = Date.now() + 15_000;
			vi.advanceTimersByTime(14_900);
			const blocker = controller.swarm({
				pointers: [{ pointerId: "A", x: 12, y: 13 }],
				durationMs: 20,
			});
			const results = Promise.allSettled([
				controller.click({ deadline, pointerId: "B", x: 5, y: 6 }),
				controller.pressKeys({ deadline, keys: ["a"] }),
				controller.typeText({
					deadline,
					text: "late",
					inputMode: "foreground",
				}),
				controller.hide({ deadline }),
				controller.swarm({
					deadline,
					pointers: [{ pointerId: "A", x: 200, y: 200 }],
				}),
			]);
			await blocker;
			for (const result of await results)
				expect(result).toMatchObject({
					status: "rejected",
					reason: { statusCode: 504 },
				});
			expect(focus).not.toHaveBeenCalled();
			expect(debuggerCommands).toHaveLength(0);
			expect(inputEvents).toHaveLength(0);
			expect(controller.getState({ pointerId: "A" })).toMatchObject({
				visible: true,
				x: 12,
				y: 13,
			});
			await controller.hide();
		} finally {
			vi.useRealTimers();
		}
	});
	it("rejects a hold that no longer fits after resolving a snapshot target", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget, debuggerCommands } =
				createPointerHarness();
			resolveRef.mockImplementationOnce(async () => {
				vi.advanceTimersByTime(80);
				return resolvedTarget;
			});
			await expect(
				controller.click({
					ref: "@e12",
					durationMs: 0,
					holdMs: 50,
					deadline: Date.now() + 100,
				})
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
				"mouseMoved",
			]);
		} finally {
			vi.useRealTimers();
		}
	});
	it("never starts a multi-click that cannot finish before the deadline", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await expect(
			controller.click({ x: 50, y: 30, clickCount: 3, holdMs: 10_000 })
		).rejects.toMatchObject({ statusCode: 504 });
		expect(debuggerCommands).toHaveLength(0);
	});
	it("does not dispatch mouse input after slow ref resolution", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget, debuggerCommands } =
				createPointerHarness();
			resolveRef.mockImplementationOnce(async () => {
				vi.advanceTimersByTime(150);
				return resolvedTarget;
			});
			await expect(
				controller.click({ ref: "@e12", deadline: Date.now() + 100 })
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands).toHaveLength(0);
		} finally {
			vi.useRealTimers();
		}
	});
	it("finishes one foreground character but rejects the next after expiry", async () => {
		vi.useFakeTimers();
		try {
			const { controller, inputEvents } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(100);
				},
			});
			await expect(
				controller.typeText({
					text: "ab",
					keyEvents: true,
					inputMode: "foreground",
					intervalMs: 100,
					deadline: Date.now() + 50,
				})
			).rejects.toMatchObject({ statusCode: 504 });
			expect(inputEvents).toEqual([
				{ type: "keyDown", keyCode: "a" },
				{ type: "char", keyCode: "a" },
				{ type: "keyUp", keyCode: "a" },
			]);
		} finally {
			vi.useRealTimers();
		}
	});
	it("allows release but blocks the next key after expiry", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(100);
				},
			});
			await expect(
				controller.pressKeys({ keys: ["a", "b"], deadline: Date.now() + 50 })
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
				"keyDown",
				"keyUp",
			]);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("keyboard press timing", () => {
	it("keeps default dwell and supports immediate release without skipping keyUp", async () => {
		const sleep = vi.fn(async () => {});
		const { controller, debuggerCommands } = createPointerHarness({ sleep });
		await controller.pressKeys({ keys: ["Tab"] });
		expect(sleep.mock.calls).toEqual([[{ durationMs: 35 }]]);
		sleep.mockClear();
		debuggerCommands.length = 0;
		await controller.pressKeys({
			keys: ["Meta+a", "Tab"],
			holdMs: 0,
			intervalMs: 0,
		});
		expect(sleep).not.toHaveBeenCalled();
		expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
			"rawKeyDown",
			"keyUp",
			"rawKeyDown",
			"keyUp",
		]);
	});
	it("keeps chord interval separate from key dwell", async () => {
		const sleep = vi.fn(async () => {});
		const { controller } = createPointerHarness({ sleep });
		await controller.pressKeys({ keys: ["a", "b"], holdMs: 9, intervalMs: 28 });
		expect(sleep.mock.calls).toEqual([
			[{ durationMs: 9 }],
			[{ durationMs: 28 }],
			[{ durationMs: 9 }],
		]);
	});

	it("charges time spent behind a queued move before dispatching a chord", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(100);
				},
			});
			const deadline = Date.now() + 700;
			const blocker = controller.swarm({
				pointers: [{ pointerId: "A", x: 12, y: 13 }],
				durationMs: 10,
			});
			const queued = controller.pressKeys({
				keys: ["a", "b"],
				holdMs: 300,
				intervalMs: 50,
				deadline,
			});
			await Promise.all([
				blocker,
				expect(queued).rejects.toMatchObject({ statusCode: 504 }),
			]);
			expect(deadline - Date.now()).toBeGreaterThan(0);
			expect(debuggerCommands).toEqual([]);
		} finally {
			vi.useRealTimers();
		}
	});
});

it("releases a held key when dwell is interrupted and accepts the next operation", async () => {
	const { controller, debuggerCommands } = createPointerHarness({
		sleep: async () => {
			throw new Error("interrupted");
		},
	});
	await expect(
		controller.pressKeys({ keys: ["Tab"], holdMs: 12 })
	).rejects.toThrow("interrupted");
	await controller.pressKeys({ keys: ["Tab"], holdMs: 0 });
	expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
		"rawKeyDown",
		"keyUp",
		"rawKeyDown",
		"keyUp",
	]);
});
