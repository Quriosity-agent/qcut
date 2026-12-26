import type { LayerGraph } from "./layer-composition.js";

export interface FeedbackBuffer {
	source: number;
	depth: number;
	stride: number;
}

export function withFeedback({
	graph,
	history,
}: {
	graph: LayerGraph;
	history: FeedbackBuffer[];
}) {
	let frame = 0;
	function historyTiming({
		seconds,
		duration,
		change,
	}: {
		seconds: number;
		duration: number;
		change: number;
	}) {
		if (change === 0) frame = 0;
		if (change === 2) frame++;
		return graph.timing({ seconds, duration, time: frame });
	}
	return { ...graph, history, historyTiming };
}
