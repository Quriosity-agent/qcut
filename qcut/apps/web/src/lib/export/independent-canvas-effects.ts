import { canvasSequence, historyStart } from "./independent-canvas-replay";
import type { TimelineTrack } from "@/types/timeline";
import { collectJianyingEffectRequests } from "./export-engine-cli-jianying-effects";
import type { RenderContext } from "./export-engine-renderer";

function independentRequests({ tracks }: { tracks: TimelineTrack[] }) {
	return collectJianyingEffectRequests({ tracks }).filter(
		(request) => request.backend === "independent"
	);
}

export function hasIndependentEffects({ tracks }: { tracks: TimelineTrack[] }) {
	return independentRequests({ tracks }).length > 0;
}

// Match the CLI's separate rounding of the start and duration. The local
// frame index anchors animations to their effect window across seeks.
export function activeIndependentEffects({
	tracks,
	currentTime,
	fps,
}: {
	tracks: TimelineTrack[];
	currentTime: number;
	fps: number;
}) {
	return activeRequests({
		requests: independentRequests({ tracks }),
		currentTime,
		fps,
	});
}
function activeRequests({
	requests,
	currentTime,
	fps,
}: {
	requests: ReturnType<typeof independentRequests>;
	currentTime: number;
	fps: number;
}) {
	const current = Math.round(currentTime * fps);
	return requests.flatMap(
		(
			{ startSeconds, durationSeconds, effectId, packageHash, adjustValues },
			layerIndex
		) => {
			const frame = current - Math.round(startSeconds * fps);
			if (frame < 0 || frame >= Math.round(durationSeconds * fps)) return [];
			return [
				{
					effectId,
					packageHash,
					frame,
					durationSeconds,
					adjustValues,
					layerIndex,
				},
			];
		}
	);
}

export async function applyIndependentCanvasEffects({
	context,
	currentTime,
	sequenceId,
	replay,
}: {
	sequenceId?: string;
	replay?: (range: {
		first: number;
		end: number;
		sequenceId: string;
	}) => Promise<void>;
	context: Pick<RenderContext, "tracks" | "canvas" | "ctx" | "fps" | "signal">;
	currentTime: number;
}) {
	const { tracks, canvas, ctx, fps, signal } = context;
	const requests = independentRequests({ tracks });
	const effects = activeRequests({ requests, currentTime, fps });
	if (!effects.length) return;
	const render = window.electronAPI?.jianyingEffects?.independentFrame;
	if (!render)
		throw new Error("当前环境无法渲染 QCut 独立特效，请使用已更新的桌面版。");
	signal?.throwIfAborted();
	const { width, height } = canvas;
	const image = ctx.getImageData(0, 0, width, height);
	const rgba = new Uint8Array(
		image.data.buffer,
		image.data.byteOffset,
		image.data.byteLength
	);
	const id =
		sequenceId ??
		canvasSequence({ context, settings: JSON.stringify(requests) });
	const draw = () =>
		render({ rgba, width, height, frameRate: fps, effects, sequenceId: id });
	const result = await draw().catch(async (error: unknown) => {
		if (!replay) throw error;
		const end = Math.round(currentTime * fps);
		const first = historyStart({ error, frame: end });
		signal?.throwIfAborted();
		await replay({ first, end, sequenceId: id });
		signal?.throwIfAborted();
		return draw();
	});
	signal?.throwIfAborted();
	if (result.byteLength !== rgba.byteLength)
		throw new Error("独立特效返回的画面尺寸不正确。");
	image.data.set(result);
	ctx.putImageData(image, 0, 0);
}
