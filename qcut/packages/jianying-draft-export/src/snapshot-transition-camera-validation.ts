import type { TransitionCameraLayout } from "@qcut/editor-core";
import {
	assertNoUnknownKeys,
	getArray,
	getFiniteNumber,
	getRecord,
	getString,
	type JsonValue,
	validationIssue,
} from "./runtime-json.js";
import { createAllowedKeySet } from "./snapshot-runtime-helpers.js";

const CAMERA_LAYOUT_KEYS = createAllowedKeySet<TransitionCameraLayout>({
	keys: { layoutDraws: true, layoutSeed: true, tweenClock: true },
});
const MAX_DRAWS = 2 * 5 * 240;
const MAX_CLOCK_TRACKS = 200;
const MAX_CLOCK_LENGTH = MAX_CLOCK_TRACKS * "199:60000,".length - 1;
const CLOCK_STEP = /^(0|[1-9][0-9]{0,2}):([1-9][0-9]{0,4})$/;

function validateTweenClock({
	path,
	value,
}: {
	path: string;
	value: JsonValue;
}) {
	const clock = getString({ path, value });
	if (clock.length > MAX_CLOCK_LENGTH) {
		throw validationIssue({
			path,
			message: "Tween clock exceeds the track limit.",
		});
	}
	let lastTrack = -1;
	let lastTime = 0;
	for (const entry of clock.split(",")) {
		const step = CLOCK_STEP.exec(entry);
		if (!step) {
			throw validationIssue({
				path,
				message: "Expected index:milliseconds pairs.",
			});
		}
		const track = Number(step[1]);
		const time = Number(step[2]);
		if (
			track <= lastTrack ||
			track >= MAX_CLOCK_TRACKS ||
			time <= lastTime ||
			time > 60_000
		) {
			throw validationIssue({
				path,
				message: "Expected increasing tracks (0–199) and times (1–60000 ms).",
			});
		}
		lastTrack = track;
		lastTime = time;
	}
}

function validateDraws({ path, value }: { path: string; value: JsonValue }) {
	const draws = getArray({ path, value });
	if (draws.length === 0 || draws.length > MAX_DRAWS) {
		throw validationIssue({
			path,
			message: `Expected 1 to ${MAX_DRAWS} layout draws.`,
		});
	}
	for (const [index, entry] of draws.entries()) {
		const drawPath = `${path}[${index}]`;
		const draw = getFiniteNumber({ path: drawPath, value: entry });
		if (draw < 0 || draw >= 1) {
			throw validationIssue({
				path: drawPath,
				message: "Expected a layout draw in [0, 1).",
			});
		}
	}
}

export function validateTransitionCameraLayout({
	path,
	value,
}: {
	path: string;
	value: JsonValue | undefined;
}): void {
	if (value === undefined) return;
	const layout = getRecord({ path, value });
	assertNoUnknownKeys({ allowed: CAMERA_LAYOUT_KEYS, path, record: layout });
	const { layoutSeed, layoutDraws, tweenClock } = layout;
	if (
		layoutSeed === undefined &&
		layoutDraws === undefined &&
		tweenClock === undefined
	) {
		throw validationIssue({ path, message: "Expected camera layout data." });
	}
	if (layoutSeed !== undefined && layoutDraws !== undefined) {
		throw validationIssue({
			path,
			message: "Layout seed and explicit draws are mutually exclusive.",
		});
	}
	if (layoutSeed !== undefined) {
		const seedPath = `${path}.layoutSeed`;
		const seed = getFiniteNumber({ path: seedPath, value: layoutSeed });
		if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
			throw validationIssue({
				path: seedPath,
				message: "Expected an unsigned 32-bit seed.",
			});
		}
	}
	if (layoutDraws !== undefined) {
		validateDraws({ path: `${path}.layoutDraws`, value: layoutDraws });
	}
	if (tweenClock !== undefined) {
		validateTweenClock({ path: `${path}.tweenClock`, value: tweenClock });
	}
}
