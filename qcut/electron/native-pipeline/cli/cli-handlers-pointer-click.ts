import {
	clickFitsDeadline,
	MAX_CLICK_HOLD_MS,
} from "../../types/claude-pointer-api.js";
import {
	pointerInputFields,
	scaledDuration,
	speedMultiplier,
} from "./cli-handlers-pointer-targets.js";
import type { CLIResult, CLIRunOptions } from "./cli-runner/types.js";

const DEFAULT_TARGET_DURATION_MS = 220;

export const CLICK_HOLD_CAPABILITY = {
	name: "state.pointer",
	minVersion: "1.4.0",
	feature: "Custom click hold time",
} as const;

type ClickTiming = Pick<
	CLIRunOptions,
	"holdMs" | "durationMs" | "speed" | "clickCount"
>;

export function unsupportedHoldError({
	action,
	holdMs,
}: {
	action?: string;
	holdMs: unknown;
}): CLIResult | undefined {
	if (holdMs !== undefined && action !== "click" && action !== "drag") {
		return {
			success: false,
			error: "--hold-ms (holdMs) only applies to pointer click and drag",
		};
	}
}

export function clickStepTiming({
	step,
	defaults,
}: {
	step: Record<string, unknown>;
	defaults: ClickTiming;
}): ClickTiming {
	const read = ({ key }: { key: keyof ClickTiming }) => {
		const value = step[key];
		if (value === undefined)
			return key === "clickCount" ? undefined : defaults[key];
		return typeof value === "number" ? value : Number.NaN;
	};
	return {
		clickCount: read({ key: "clickCount" }),
		holdMs: read({ key: "holdMs" }),
		durationMs: read({ key: "durationMs" }),
		speed: read({ key: "speed" }) ?? 1,
	};
}

export function scaledTargetTiming({ durationMs, holdMs, speed }: ClickTiming) {
	const multiplier = speedMultiplier({ speed });
	return {
		...(durationMs !== undefined || speed !== undefined
			? {
					durationMs: scaledDuration(
						durationMs,
						multiplier,
						DEFAULT_TARGET_DURATION_MS
					),
				}
			: {}),
		...(holdMs !== undefined ? { holdMs: holdMs / multiplier } : {}),
	};
}

export function clickTimingError({
	holdMs,
	clickCount,
	durationMs,
	speed,
}: ClickTiming): CLIResult | undefined {
	const input = pointerInputFields({
		options: { clickCount },
		allowClickCount: true,
	});
	if (!input.ok) return { success: false, error: input.error };
	if (speed !== undefined && (!Number.isFinite(speed) || speed <= 0))
		return { success: false, error: "--speed must be greater than 0" };
	const timing = scaledTargetTiming({ durationMs, holdMs, speed });
	if (
		(durationMs !== undefined &&
			(!Number.isFinite(durationMs) || durationMs < 0)) ||
		(timing.durationMs !== undefined && !Number.isFinite(timing.durationMs))
	)
		return {
			success: false,
			error: "--duration-ms must be a finite non-negative number",
		};
	if (
		holdMs !== undefined &&
		(!Number.isFinite(holdMs) ||
			holdMs < 0 ||
			holdMs > MAX_CLICK_HOLD_MS ||
			(timing.holdMs ?? 0) > MAX_CLICK_HOLD_MS)
	)
		return {
			success: false,
			error: `--hold-ms must be between 0 and ${MAX_CLICK_HOLD_MS} ms before and after speed adjustment`,
		};
	if (!clickFitsDeadline({ ...timing, clickCount })) {
		return {
			success: false,
			error:
				"Click movement, holds and gaps must fit within the pointer request timeout",
		};
	}
}
