import { describe, expect, it } from "vitest";
import {
	parseAgentPointerButton,
	parseKeyboardPressRequest,
	parseSwarmRequest,
	parseAgentPointerClickCount,
	parseAgentPointerDragMode,
	parseAgentPointerInputMode,
	parseAgentPointerModifiers,
	parseAgentPointerTarget,
	parseAgentPointerWindowId,
	parseTargetRequest,
} from "../http/claude-http-pointer-routes.js";

describe("parseAgentPointerTarget", () => {
	it("accepts a snapshot ref", () => {
		expect(parseAgentPointerTarget({ value: { ref: " @e12 " } })).toEqual({
			ref: "@e12",
		});
	});

	it("accepts a complete coordinate pair", () => {
		expect(parseAgentPointerTarget({ value: { x: 120, y: 340 } })).toEqual({
			x: 120,
			y: 340,
		});
	});

	it("rejects ambiguous and partial targets", () => {
		expect(() =>
			parseAgentPointerTarget({ value: { ref: "@e1", x: 1, y: 2 } })
		).toThrow("either ref or coordinates");
		expect(() => parseAgentPointerTarget({ value: { x: 1 } })).toThrow(
			"both x and y"
		);
		expect(() => parseAgentPointerTarget({ value: {} })).toThrow(
			"requires either ref or x/y"
		);
	});

	it("allows an omitted target when the caller supplies a pointer fallback", () => {
		expect(parseAgentPointerTarget({ value: {}, required: false })).toEqual({});
	});

	it("defaults to background input and validates explicit foreground mode", () => {
		expect(parseAgentPointerInputMode({ value: undefined })).toBe("background");
		expect(parseAgentPointerInputMode({ value: "foreground" })).toBe(
			"foreground"
		);
		expect(() => parseAgentPointerInputMode({ value: "silent" })).toThrow(
			"background' or 'foreground"
		);
	});

	it("accepts the HTML5 drag modes and rejects anything else", () => {
		expect(parseAgentPointerDragMode({ value: undefined })).toBeUndefined();
		expect(parseAgentPointerDragMode({ value: "auto" })).toBe("auto");
		expect(parseAgentPointerDragMode({ value: "html5" })).toBe("html5");
		expect(parseAgentPointerDragMode({ value: "mouse" })).toBe("mouse");
		expect(() => parseAgentPointerDragMode({ value: "native" })).toThrow(
			"'auto', 'html5', or 'mouse'"
		);
		expect(() => parseAgentPointerDragMode({ value: 1 })).toThrow(
			"'auto', 'html5', or 'mouse'"
		);
	});

	it("normalizes modifier aliases and rejects unknown ones", () => {
		expect(parseAgentPointerModifiers({ value: undefined })).toBeUndefined();
		expect(
			parseAgentPointerModifiers({ value: ["shift", "cmd", "Shift", "ctrl"] })
		).toEqual(["Shift", "Meta", "Control"]);
		expect(parseAgentPointerModifiers({ value: "option, super" })).toEqual([
			"Alt",
			"Meta",
		]);
		expect(() => parseAgentPointerModifiers({ value: ["hyper"] })).toThrow(
			"Unsupported pointer modifier"
		);
		expect(() => parseAgentPointerModifiers({ value: 3 })).toThrow(
			"must be an array"
		);
	});

	it("validates buttons and click counts", () => {
		expect(parseAgentPointerButton({ value: undefined })).toBeUndefined();
		expect(parseAgentPointerButton({ value: "middle" })).toBe("middle");
		expect(() => parseAgentPointerButton({ value: "back" })).toThrow(
			"'left', 'middle', or 'right'"
		);
		expect(parseAgentPointerClickCount({ value: 3 })).toBe(3);
		expect(() => parseAgentPointerClickCount({ value: 4 })).toThrow(
			"from 1 to 3"
		);
		expect(() => parseAgentPointerClickCount({ value: 1.5 })).toThrow(
			"from 1 to 3"
		);
	});

	it.each([0, 55, 10_000])("preserves a %d ms click hold", (holdMs) => {
		expect(parseTargetRequest({ body: { x: 1, y: 2, holdMs } }).holdMs).toBe(
			holdMs
		);
	});
	it.each([
		-1,
		10001,
		Infinity,
		NaN,
		"0",
		null,
	])("rejects invalid click hold %s", (holdMs) => {
		expect(() => parseTargetRequest({ body: { x: 1, y: 2, holdMs } })).toThrow(
			"holdMs"
		);
	});
	it("validates movement, all press cycles and gaps against the original deadline", () => {
		const body = { x: 1, y: 2, holdMs: 4800, clickCount: 3 };
		expect(() =>
			parseTargetRequest({ body: { ...body, durationMs: 440 } })
		).toThrow("request timeout");
		expect(
			parseTargetRequest({ body: { ...body, durationMs: 439 } }).holdMs
		).toBe(4800);
	});
	it("rejects button, holdMs and clickCount on routes that ignore them", () => {
		expect(
			parseTargetRequest({ body: { x: 10, y: 20, button: "middle" } }).button
		).toBe("middle");
		for (const action of [
			"move",
			"hover",
			"double-click",
			"right-click",
		] as const) {
			expect(() =>
				parseTargetRequest({ body: { x: 10, y: 20, button: "middle" }, action })
			).toThrow("click route only");
			expect(() =>
				parseTargetRequest({ body: { x: 10, y: 20, holdMs: 0 }, action })
			).toThrow("click route only");
			expect(() =>
				parseTargetRequest({ body: { x: 10, y: 20, clickCount: 2 }, action })
			).toThrow("click route only");
			expect(
				parseTargetRequest({ body: { x: 10, y: 20 }, action }).button
			).toBeUndefined();
		}
	});

	it("accepts positive integer window ids from bodies and query strings", () => {
		expect(parseAgentPointerWindowId({ value: undefined })).toBeUndefined();
		expect(parseAgentPointerWindowId({ value: "" })).toBeUndefined();
		expect(parseAgentPointerWindowId({ value: 3 })).toBe(3);
		expect(parseAgentPointerWindowId({ value: "12" })).toBe(12);
		expect(() => parseAgentPointerWindowId({ value: 0 })).toThrow(
			"positive integer"
		);
		expect(() => parseAgentPointerWindowId({ value: "main" })).toThrow(
			"positive integer"
		);
	});
});

describe("parseSwarmRequest", () => {
	const pointer = { pointerId: "剪辑_2", x: 12, y: 21 };
	it("accepts named coordinates and snapshot refs in one window", () => {
		const body = {
			windowId: 5,
			durationMs: 0,
			pointers: [pointer, { pointerId: "Clip-3", ref: "@e9" }],
		};
		expect(parseSwarmRequest({ body })).toEqual(body);
	});
	it.each(
		[
			[],
			[pointer, pointer],
			[{ x: 4, y: 6 }],
			[{ ...pointer, pointerId: "a b" }],
			[{ ...pointer, pointerId: "a".repeat(25) }],
			[{ pointerId: "A", x: 12 }],
			Array.from({ length: 13 }, (_, i) => ({
				...pointer,
				pointerId: String(i),
			})),
		].map((pointers) => ({ pointers }))
	)("rejects invalid formation %#", ({ pointers }) => {
		expect(() => parseSwarmRequest({ body: { pointers } })).toThrow();
	});
	it.each([-1, 5001, Number.NaN])("rejects duration %s", (durationMs) => {
		expect(() =>
			parseSwarmRequest({ body: { durationMs, pointers: [pointer] } })
		).toThrow();
	});
});

describe("parseKeyboardPressRequest", () => {
	it("preserves explicit zero and omits dwell on old requests", () => {
		expect(
			parseKeyboardPressRequest({ keys: [" Tab "], holdMs: 0 })
		).toMatchObject({ keys: ["Tab"], holdMs: 0 });
		expect(parseKeyboardPressRequest({ keys: ["a"] })).not.toHaveProperty(
			"holdMs"
		);
	});
	it.each([
		"0",
		null,
		Infinity,
		NaN,
		true,
	])("rejects hold %s unless it is a finite number", (holdMs) => {
		expect(() => parseKeyboardPressRequest({ keys: ["Tab"], holdMs })).toThrow(
			"'holdMs' must be a finite number"
		);
	});
	it.each([-1, 10_001])("rejects out-of-range hold %d", (holdMs) => {
		expect(() => parseKeyboardPressRequest({ keys: ["Tab"], holdMs })).toThrow(
			"holdMs must be between 0 and 10000 ms"
		);
	});
	it("rejects two holds and an interval that exhaust the 15 second budget", () => {
		expect(() =>
			parseKeyboardPressRequest({
				keys: ["a", "b"],
				holdMs: 7490,
				intervalMs: 20,
			})
		).toThrow("Insufficient time to complete keyboard presses");
	});
	it("accepts two holds and an interval just below the budget", () => {
		const request = { keys: ["a", "b"], holdMs: 7489, intervalMs: 20 };
		expect(parseKeyboardPressRequest(request)).toMatchObject(request);
	});
	it("accepts the maximum single-key hold", () => {
		expect(
			parseKeyboardPressRequest({ keys: ["Tab"], holdMs: 10_000 })
		).toMatchObject({ holdMs: 10_000 });
	});
});
