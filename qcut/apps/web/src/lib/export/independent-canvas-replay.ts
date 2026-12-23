import type { RenderContext } from "./export-engine-renderer";
import { COMPOSITION_CANVAS_CONTEXT_SETTINGS } from "./composition-canvas-context";

type CanvasSource = Pick<RenderContext, "tracks" | "canvas"> &
	Partial<
		Pick<
			RenderContext,
			"mediaItems" | "backgroundColor" | "independentSequenceScope"
		>
	>;
interface Sequence
	extends Omit<CanvasSource, "canvas" | "independentSequenceScope"> {
	id: string;
	settings: string;
}
const sequences = new WeakMap<object, Sequence>();

export function canvasSequence({
	context: {
		canvas,
		tracks,
		mediaItems,
		backgroundColor,
		independentSequenceScope,
	},
	settings,
}: {
	context: CanvasSource;
	settings: string;
}) {
	const scope = independentSequenceScope ?? canvas;
	const previous = sequences.get(scope);
	if (
		previous &&
		previous.tracks === tracks &&
		previous.mediaItems === mediaItems &&
		previous.backgroundColor === backgroundColor &&
		previous.settings === settings
	)
		return previous.id;
	const id = crypto.randomUUID();
	sequences.set(scope, { id, tracks, mediaItems, backgroundColor, settings });
	return id;
}

export function historyStart({
	error,
	frame,
}: {
	error: unknown;
	frame: number;
}) {
	if (!(error instanceof Error)) throw error;
	const match = /\bQCUT_EFFECT_REPLAY_REQUIRED_(\d+)\b/.exec(error.message);
	const count = Number(match?.[1]);
	if (!Number.isSafeInteger(count) || count <= 0 || count > frame) throw error;
	return frame - count;
}

interface ReplayRange {
	first: number;
	end: number;
	sequenceId: string;
}
type DrawFrame = (options: {
	context: RenderContext;
	currentTime: number;
	sequenceId: string;
}) => Promise<void>;
export async function replayCanvasHistory({
	context,
	render,
	first,
	end,
	sequenceId,
}: ReplayRange & { context: RenderContext; render: DrawFrame }) {
	const { signal, canvas: source, fps } = context;
	signal?.throwIfAborted();
	const canvas = document.createElement("canvas");
	canvas.width = source.width;
	canvas.height = source.height;
	const ctx = canvas.getContext("2d", {
		...COMPOSITION_CANVAS_CONTEXT_SETTINGS,
		alpha: true,
		desynchronized: false,
	});
	if (!ctx || !("getImageData" in ctx))
		throw new Error("无法创建独立特效的历史帧画布。");
	const sequentialVideo = context.sequentialVideo
		? new (
				await import("./export-sequential-video-source")
			).SequentialVideoRegistry()
		: undefined;
	const scratch: RenderContext = {
		...context,
		canvas,
		ctx,
		sequentialVideo,
		videoCache: new Map(),
		usedImages: new Set(),
		isolatedCompositor: true,
	};
	async function draw({ frame }: { frame: number }) {
		signal?.throwIfAborted();
		await render({ context: scratch, currentTime: frame / fps, sequenceId });
	}
	// Divide long seeks into ordered ranges to keep the pending promise chain logarithmic.
	async function visit({
		from,
		until,
	}: {
		from: number;
		until: number;
	}): Promise<void> {
		if (from >= until) return;
		if (until - from > 1) {
			const middle = from + Math.floor((until - from) / 2);
			await visit({ from, until: middle });
			return visit({ from: middle, until });
		}
		try {
			await draw({ frame: from });
		} catch (error) {
			// An overlapping upstream effect can require an earlier start.
			const earlier = historyStart({ error, frame: from });
			await visit({ from: earlier, until: from });
			await draw({ frame: from });
		}
	}
	try {
		await visit({ from: first, until: end });
	} finally {
		try {
			for (const video of scratch.videoCache.values()) {
				video.pause();
				video.removeAttribute("src");
				video.load();
			}
		} finally {
			canvas.width = 0;
			canvas.height = 0;
			await sequentialVideo?.disposeAll();
		}
	}
}
