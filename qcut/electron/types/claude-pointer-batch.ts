import {
	MAX_NAMED_POINTERS,
	type AgentPointerPoint,
} from "./claude-pointer-api.js";

export const BATCH_CAPABILITY = {
	name: "state.pointer",
	minVersion: "1.6.0",
	feature: "Batched background pointer edits",
} as const;

export type PointerBatchStep = AgentPointerPoint & { pointerId?: string } & (
		| { action: "click" }
		| { action: "fill"; text: string }
	);

export interface PointerBatchRequest {
	steps: PointerBatchStep[];
	windowId?: number;
	deadline?: number;
}

export function validPointerId({ value }: { value: string }): boolean {
	return /^[\p{L}\p{N}_-]{1,24}$/u.test(value);
}

const fields = new Set(["action", "x", "y", "pointerId", "text"]);

export function parsePointerBatch({
	steps,
}: {
	steps: unknown;
}): { error: string } | { steps: PointerBatchStep[] } {
	if (!Array.isArray(steps) || steps.length < 1 || steps.length > 32)
		return { error: "A pointer batch requires 1–32 steps." };
	const parsed: PointerBatchStep[] = [];
	const pointers = new Set<string>();
	for (const value of steps) {
		const prefix = "Pointer batch step " + (parsed.length + 1);
		if (
			!value ||
			typeof value !== "object" ||
			Array.isArray(value) ||
			Object.keys(value).some((key) => !fields.has(key))
		)
			return { error: prefix + " has invalid fields." };
		const { pointerId, x, y, action, text } = value as Record<string, unknown>;
		if (pointerId !== undefined) {
			if (
				typeof pointerId !== "string" ||
				!validPointerId({ value: pointerId })
			)
				return { error: prefix + " has an invalid pointerId." };
			pointers.add(pointerId);
		}
		if (
			typeof x !== "number" ||
			typeof y !== "number" ||
			!Number.isFinite(x) ||
			!Number.isFinite(y) ||
			x < 0 ||
			y < 0
		)
			return { error: prefix + " needs non-negative x and y coordinates." };
		const point = {
			x: Math.round(x),
			y: Math.round(y),
			...(pointerId === undefined ? {} : { pointerId }),
		};
		if (action === "fill" && typeof text === "string")
			parsed.push({ ...point, action, text });
		else if (action === "click" && text === undefined)
			parsed.push({ ...point, action });
		else
			return { error: prefix + " must be a click or a fill with string text." };
	}
	if (pointers.size > MAX_NAMED_POINTERS)
		return { error: "Too many named pointers in this batch." };
	return { steps: parsed };
}
