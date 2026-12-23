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
	const current = Math.round(currentTime * fps);
	return independentRequests({ tracks }).flatMap(
		({
			startSeconds,
			durationSeconds,
			effectId,
			packageHash,
			adjustValues,
		}) => {
			const frame = current - Math.round(startSeconds * fps);
			if (frame < 0 || frame >= Math.round(durationSeconds * fps)) return [];
			return [{ effectId, packageHash, frame, durationSeconds, adjustValues }];
		}
	);
}

export async function applyIndependentCanvasEffects({
	context,
	currentTime,
}: {
	context: Pick<RenderContext, "tracks" | "canvas" | "ctx" | "fps" | "signal">;
	currentTime: number;
}) {
	const { tracks, canvas, ctx, fps, signal } = context;
	const effects = activeIndependentEffects({ tracks, currentTime, fps });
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
	const result = await render({ rgba, width, height, frameRate: fps, effects });
	signal?.throwIfAborted();
	if (result.byteLength !== rgba.byteLength)
		throw new Error("独立特效返回的画面尺寸不正确。");
	image.data.set(result);
	ctx.putImageData(image, 0, 0);
}
