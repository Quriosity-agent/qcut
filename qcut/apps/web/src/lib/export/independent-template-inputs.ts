import { normalizeTrackOrder, type MediaElement } from "@/types/timeline";
import { getMediaTimelineDuration } from "@/lib/video/video-timing";
import {
	planMultiInput,
	TEMPLATE_PROFILES,
	type TimelineInput,
} from "../../../../../electron/qcut-independent-effect/multi-input-plan";
import type { RenderContext } from "./export-engine-renderer";
import type {
	activeRequests,
	independentRequests,
} from "./independent-canvas-effects";
import { COMPOSITION_CANVAS_CONTEXT_SETTINGS } from "./composition-canvas-context";

type Request = ReturnType<typeof independentRequests>[number];
type Layer = ReturnType<typeof activeRequests>[number];
type Source = {
	element: MediaElement;
	mediaItem: RenderContext["mediaItems"][number];
};
type Sample = Source & { offset: number };
export type RenderTemplateSource = (
	options: Sample & { context: RenderContext }
) => Promise<void>;
const byId = new Map(
	TEMPLATE_PROFILES.map((p) => ["jy-effect-" + p.effectId, p])
);
export function isTemplate({ effectId }: { effectId: string }) {
	return byId.has(effectId);
}

function timeline({
	tracks,
	mediaItems,
	fps,
}: Pick<RenderContext, "tracks" | "mediaItems" | "fps">) {
	const items = new Map(mediaItems.map((item) => [item.id, item]));
	const sources = new Map<string, Source>();
	const clips: TimelineInput[] = [];
	const ordered = normalizeTrackOrder({ tracks });
	const layers = new Map<string, number>();
	for (const [index, track] of ordered.entries()) {
		const layer = ordered.length - index;
		layers.set(track.id, layer);
		if (track.hidden || track.muted || track.type === "audio") continue;
		for (const element of track.elements) {
			if (element.type !== "media" || element.hidden) continue;
			const mediaItem = items.get(element.mediaId);
			if (!mediaItem || mediaItem.type === "audio") continue;
			const duration = Math.round(getMediaTimelineDuration(element, fps) * 1e6);
			if (!(duration > 0)) continue;
			const seqIn = Math.round(element.startTime * 1e6);
			sources.set(element.id, { element, mediaItem });
			// Split playback time, then let the normal media renderer apply trim, reverse and speed once.
			clips.push({
				id: element.id,
				layer,
				seqIn,
				seqOut: seqIn + duration,
				trimIn: 0,
				trimOut: duration,
				kind: mediaItem.type,
			});
		}
	}
	return { sources, clips, layers };
}

export function sampleTemplate({
	context,
	request,
	effect,
}: {
	context: Pick<RenderContext, "tracks" | "mediaItems" | "fps">;
	request: Request;
	effect: Layer;
}): (Sample | null)[] | undefined {
	const preset = byId.get(effect.effectId);
	if (!preset || request.targetElementId) return;
	const { sources, clips, layers } = timeline(context);
	const seqIn = Math.round(request.startSeconds * 1e6);
	const timeUs = seqIn + Math.round((effect.frame * 1e6) / context.fps);
	const plan = planMultiInput({
		clips,
		effect: {
			effectId: preset.effectId,
			packageHash: effect.packageHash,
			seqIn,
			seqOut: seqIn + Math.round(request.durationSeconds * 1e6),
			layer:
				layers.get(request.templateTrackId ?? "") ?? context.tracks.length + 1,
			instance: effect.layerIndex,
			controls: Object.fromEntries(
				(effect.adjustValues ?? []).map(({ key, value }) => [key, value])
			),
		},
	});
	return plan.sample({ timeUs }).inputs.map((span) => {
		if (!span) return null;
		const source = sources.get(span.sourceId);
		if (!source) throw new Error("Missing template source.");
		const length = span.trimOut - span.trimIn;
		if (length <= 0) return null;
		const elapsed = timeUs - span.seqIn;
		const local =
			span.mode === "loop"
				? elapsed % length
				: Math.min(elapsed, Math.max(0, length - 1e6 / context.fps));
		return { ...source, offset: (span.trimIn + local) / 1e6 };
	});
}

function plane({ ctx }: Pick<RenderContext, "ctx">) {
	const { width, height } = ctx.canvas;
	const { data } = ctx.getImageData(0, 0, width, height);
	return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

export async function scheduleTemplates({
	context,
	effects,
	requests,
	render,
}: {
	context: RenderContext;
	effects: Layer[];
	requests: Request[];
	render?: RenderTemplateSource;
}) {
	if (!effects.some(isTemplate)) return effects;
	let scratch: RenderContext | undefined;
	const { width, height } = context.canvas;
	const cache = new Map<string, Promise<Uint8Array>>();
	// A media decoder can serve several offsets in this frame. Serialize seeks and reuse identical samples.
	let tail = Promise.resolve();
	function read(sample: Sample | null) {
		const key = sample
			? JSON.stringify([sample.element.id, sample.offset])
			: "";
		const cached = cache.get(key);
		if (cached) return cached;
		if ((cache.size + 1) * width * height * 4 > 256 * 1024 * 1024)
			throw new Error("Too many simultaneous template inputs.");
		const pending = tail.then(async () => {
			context.signal?.throwIfAborted();
			if (!sample) return new Uint8Array(width * height * 4);
			if (!render || !sample.mediaItem.url)
				throw new Error("Template input is unavailable.");
			if (!scratch) {
				const canvas = document.createElement("canvas");
				canvas.width = width;
				canvas.height = height;
				const ctx = canvas.getContext("2d", {
					...COMPOSITION_CANVAS_CONTEXT_SETTINGS,
					alpha: true,
					willReadFrequently: true,
				});
				if (!ctx) throw new Error("Cannot create template input canvas.");
				scratch = { ...context, canvas, ctx, strictMediaErrors: true };
			}
			const { ctx } = scratch;
			ctx.clearRect(0, 0, width, height);
			ctx.save();
			try {
				await render({ ...sample, context: scratch });
				context.signal?.throwIfAborted();
				return plane(scratch);
			} finally {
				ctx.restore();
			}
		});
		tail = pending.then(
			() => {},
			() => {}
		);
		cache.set(key, pending);
		return pending;
	}
	const results = await Promise.all(
		effects.map(async (effect) => {
			const samples = sampleTemplate({
				context,
				request: requests[effect.layerIndex],
				effect,
			});
			if (!samples) return effect;
			if (!samples.some(Boolean)) return null;
			return { ...effect, slots: await Promise.all(samples.map(read)) };
		})
	);
	return results.filter((effect) => effect !== null);
}
