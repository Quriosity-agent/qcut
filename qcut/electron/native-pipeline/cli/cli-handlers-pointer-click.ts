import { MAX_CLICK_HOLD_MS } from "../../types/claude-pointer-api.js";
import type { CLIResult, CLIRunOptions } from "./cli-runner/types.js";

export const DEFAULT_TARGET_DURATION_MS = 220;

export const CLICK_HOLD_CAPABILITY = {
	name: "state.pointer",
	minVersion: "1.4.0",
	feature: "Custom click hold time",
} as const;

type ClickTiming = Pick<CLIRunOptions, "holdMs" | "durationMs" | "speed">;

export function clickStepTiming({
	step,
	defaults,
}: {
	step: Record<string, unknown>;
	defaults: ClickTiming;
}): ClickTiming {
	const read = ({ key }: { key: keyof ClickTiming }) => {
		const value = step[key];
		if (value === undefined) return defaults[key];
		return typeof value === "number" ? value : Number.NaN;
	};
	return {
		holdMs: read({ key: "holdMs" }),
		durationMs: read({ key: "durationMs" }),
		speed: read({ key: "speed" }) ?? 1,
	};
}

export function clickTimingError({
	holdMs,
	durationMs = DEFAULT_TARGET_DURATION_MS,
	speed = 1,
}: ClickTiming): CLIResult | undefined {
	if (!Number.isFinite(speed) || speed <= 0)
		return { success: false, error: "--speed must be greater than 0" };
	if (
		!Number.isFinite(durationMs) ||
		durationMs < 0 ||
		!Number.isFinite(durationMs / speed)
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
			holdMs / speed > MAX_CLICK_HOLD_MS)
	)
		return {
			success: false,
			error: `--hold-ms must be between 0 and ${MAX_CLICK_HOLD_MS} ms before and after speed adjustment`,
		};
}
