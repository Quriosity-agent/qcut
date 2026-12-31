import type { TrackedLegFrame } from "@qcut/editor-core";
import { createLegPatchTracker } from "./leg-patch-tracker";

function seekForTracking({
	video,
	time,
	signal,
}: {
	video: HTMLVideoElement;
	time: number;
	signal: AbortSignal;
}): Promise<void> {
	signal.throwIfAborted();
	if (
		!video.seeking &&
		video.readyState >= 2 &&
		Math.abs(video.currentTime - time) < 1e-6
	)
		return Promise.resolve();
	return new Promise<void>((resolve, reject) => {
		const cleanup = () => {
			clearTimeout(timer);
			video.removeEventListener("seeked", onSeeked);
			video.removeEventListener("error", onError);
			signal.removeEventListener("abort", onAbort);
		};
		const onSeeked = () => {
			cleanup();
			if (video.readyState < 2 || Math.abs(video.currentTime - time) > 0.001) {
				reject(new Error("Leg tracking could not decode the requested frame"));
				return;
			}
			resolve();
		};
		const onError = () => {
			cleanup();
			reject(new Error("Leg tracking could not seek the source video"));
		};
		const onAbort = () => {
			cleanup();
			reject(signal.reason);
		};
		const timer = setTimeout(onError, 10000);
		video.addEventListener("seeked", onSeeked);
		video.addEventListener("error", onError);
		signal.addEventListener("abort", onAbort, { once: true });
		try {
			video.currentTime = time;
		} catch (error) {
			cleanup();
			reject(error);
		}
	});
}

export async function trackLegMotion({
	video,
	seed,
	endTime,
	fps,
	signal,
	onProgress,
}: {
	video: HTMLVideoElement;
	seed: TrackedLegFrame;
	endTime: number;
	fps: number;
	signal: AbortSignal;
	onProgress: (fraction: number) => void;
}): Promise<TrackedLegFrame[]> {
	signal.throwIfAborted();
	if (
		!video.videoWidth ||
		!video.videoHeight ||
		!Number.isFinite(video.duration) ||
		!video.paused
	)
		throw new Error("Leg tracking requires a paused video with metadata");
	const stop = Math.min(endTime, video.duration);
	const count = Math.ceil((stop - seed.time) * fps - 1e-7);
	if (
		!Number.isFinite(endTime) ||
		seed.time < 0 ||
		!(fps > 0) ||
		!Number.isSafeInteger(count) ||
		count < 1 ||
		count > 18000
	)
		throw new RangeError("Invalid leg tracking interval");
	if (!seed.left && !seed.right)
		throw new Error("Leg tracking requires a seed leg");
	const canvas = document.createElement("canvas");
	const scale = Math.min(
		1,
		576 / Math.max(video.videoWidth, video.videoHeight)
	);
	const width = Math.max(1, Math.round(video.videoWidth * scale));
	const height = Math.max(1, Math.round(video.videoHeight * scale));
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("Leg tracking canvas unavailable");
	const read = ({ time }: { time: number }) => {
		const midpoint = time + Math.min(1 / fps, stop - time) * 0.5;
		return seekForTracking({ video, time: midpoint, signal }).then(() => {
			signal.throwIfAborted();
			context.drawImage(video, 0, 0, width, height);
			return context.getImageData(0, 0, width, height);
		});
	};
	const first = await read({ time: seed.time });
	const left = seed.left && createLegPatchTracker({ first, leg: seed.left });
	const right = seed.right && createLegPatchTracker({ first, leg: seed.right });
	const frames = [seed];
	onProgress(1 / count);
	// A single decoder owns the seek cursor. Keep only the active frame in flight.
	function* remainingFrames() {
		for (let i = 1; i < count; i++) {
			const time = seed.time + i / fps;
			yield read({ time }).then((image) => ({ time, image }));
		}
	}
	for await (const { time, image } of remainingFrames()) {
		signal.throwIfAborted();
		frames.push({
			time,
			...(left ? { left: left({ image }) } : {}),
			...(right ? { right: right({ image }) } : {}),
		});
		onProgress(frames.length / count);
	}
	signal.throwIfAborted();
	return frames;
}
