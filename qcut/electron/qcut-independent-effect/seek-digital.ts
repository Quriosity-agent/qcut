import { firstTemporalDraw } from "./dv-passes.js";
import { seekSeconds } from "./effect-clock.js";
import { focusClock } from "./focus-dv-clock.js";
import type { LayerSession } from "./layer-session.js";
import { dcrGraph } from "./seek-dcr.js";
import type { DigitalKind } from "./seek-digital-presets.js";
import { focusDvGraph } from "./seek-focus-dv.js";
import { materialStages, openGraphSession } from "./seek-graph.js";

export function digitalClock({
	frameRate,
	focusTime,
}: {
	frameRate: number;
	focusTime?: ReturnType<typeof focusClock>;
}) {
	const first = firstTemporalDraw();
	return ({
		seconds,
		historyChange,
	}: {
		seconds: number;
		historyChange?: number;
	}) => {
		const initial = first({ historyChange });
		if (focusTime) return [initial, ...focusTime({ seconds })];
		// For 100 ms the scanlines compare against the current image.
		// At low frame rates the second draw sees a still-empty history target.
		return [
			Number(initial || seekSeconds({ seconds }) <= 0.1),
			Number(Math.round(seconds * frameRate) === 1),
		];
	};
}

export function openDigital({
	kind,
	...session
}: LayerSession & { kind: DigitalKind }) {
	const plan = { ...session, shaders: materialStages(session) };
	const focus = kind === "focus-dv";
	const { graph, source } = focus
		? focusDvGraph(plan)
		: { graph: dcrGraph(plan), source: 0 };
	const focusTime = focus
		? focusClock({
				animation: session.data.animation,
				intensity: session.values[1],
			})
		: undefined;
	const { frameRate } = session;
	return openGraphSession({
		...session,
		passes: graph.passes.map(({ clockSlot: _, ...pass }) => pass),
		premultiply: { name: "*", rounding: "byte" },
		history: {
			frameRate,
			captures: [{ source, depth: 1, stride: 1 }],
		},
		clock: digitalClock({ frameRate, focusTime }),
	});
}
