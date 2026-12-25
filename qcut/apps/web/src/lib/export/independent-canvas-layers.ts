import {
	scheduleTemplates,
	type RenderTemplateSource,
} from "./independent-template-inputs";
import type { RenderContext } from "./export-engine-renderer";
import { COMPOSITION_CANVAS_CONTEXT_SETTINGS } from "./composition-canvas-context";
import {
	activeRequests,
	applyIndependentCanvasEffects,
	independentRequests,
} from "./independent-canvas-effects";
import { canvasSequence } from "./independent-canvas-replay";

const scratchLayers = new WeakMap<
	HTMLCanvasElement,
	CanvasRenderingContext2D
>();

function prepareLayer({ context }: { context: RenderContext }) {
	const source = context.canvas;
	let ctx = scratchLayers.get(source);
	if (
		!ctx ||
		ctx.canvas.width !== source.width ||
		ctx.canvas.height !== source.height
	) {
		const canvas = document.createElement("canvas");
		canvas.width = source.width;
		canvas.height = source.height;
		const layer = canvas.getContext("2d", {
			...COMPOSITION_CANVAS_CONTEXT_SETTINGS,
			alpha: true,
		});
		if (!layer) throw new Error("无法创建独立特效的片段画布。");
		ctx = layer;
		scratchLayers.set(source, ctx);
	} else {
		ctx.clearRect(0, 0, source.width, source.height);
	}
	return { ...context, ctx, canvas: ctx.canvas };
}

type Draw = (context: RenderContext) => Promise<void>;
type Replay = Parameters<typeof applyIndependentCanvasEffects>[0]["replay"];

export function independentCanvasLayers({
	context,
	currentTime,
	sequenceId,
	renderSource,
	replay,
}: {
	context: RenderContext;
	currentTime: number;
	sequenceId?: string;
	replay?: Replay;
	renderSource?: RenderTemplateSource;
}) {
	const requests = independentRequests({ tracks: context.tracks });
	if (!requests.length) return;
	const active = activeRequests({ requests, currentTime, fps: context.fps });
	if (!active.length) return;
	const id =
		sequenceId ??
		canvasSequence({ context, settings: JSON.stringify(requests) });
	const groups = new Map<string | undefined, typeof active>();
	for (const effect of active) {
		const target = requests[effect.layerIndex].targetElementId;
		const group = groups.get(target);
		if (group) group.push(effect);
		else groups.set(target, [effect]);
	}
	async function processLayer({
		target,
		layer,
	}: {
		target?: string;
		layer: RenderContext;
	}) {
		const effects = groups.get(target);
		if (!effects) return;
		await applyIndependentCanvasEffects({
			context: layer,
			currentTime,
			replay,
			selection: {
				effects: await scheduleTemplates({
					context: layer,
					effects,
					requests,
					render: renderSource,
				}),
				sequenceId: id,
				clip: target !== undefined,
			},
		});
	}
	return {
		async draw({ elementId, render }: { elementId: string; render: Draw }) {
			if (!groups.has(elementId)) return render(context);
			const layer = prepareLayer({ context });
			layer.ctx.save();
			try {
				await render(layer);
			} finally {
				layer.ctx.restore();
			}
			await processLayer({ target: elementId, layer });
			context.signal?.throwIfAborted();
			context.ctx.drawImage(layer.canvas, 0, 0);
		},
		finish: () => processLayer({ layer: context }),
	};
}
