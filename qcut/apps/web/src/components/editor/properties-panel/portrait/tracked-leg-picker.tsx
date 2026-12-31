import { useEffect, useRef, useState } from "react";
import type { TrackedLeg, TrackedLegFrame } from "@qcut/editor-core";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { createObjectURL, revokeObjectURL } from "@/lib/media/blob-manager";
import { getVideoSource } from "@/lib/media/media-source";
import { trackLegMotion } from "@/lib/portrait/leg-motion-tracker";
import type { MediaItem } from "@/stores/media/media-store-types";

export interface TrackedLegSource {
	media: Pick<MediaItem, "id" | "file" | "localPath" | "metadata" | "url">;
	startTime: number;
	endTime: number;
	fps: number;
}

interface Mark {
	x: number;
	y: number;
}

const STEPS = [
	["左大腿上端", "Left upper thigh"],
	["左膝", "Left knee"],
	["左脚踝", "Left ankle"],
	["右大腿上端", "Right upper thigh"],
	["右膝", "Right knee"],
	["右脚踝", "Right ankle"],
] as const;

function seedLeg({
	marks,
	video,
}: {
	marks: Mark[];
	video: HTMLVideoElement;
}): TrackedLeg {
	const [hip, knee, ankle] = marks;
	// Point radii and horizontal coordinates both use the source width.
	const height = ((ankle.y - hip.y) * video.videoHeight) / video.videoWidth;
	const radius = (fraction: number) =>
		Math.max(0.001, Math.min(0.5, fraction * height));
	return {
		hip: { ...hip, radius: radius(0.13) },
		knee: { ...knee, radius: radius(0.115) },
		ankle: { ...ankle, radius: radius(0.069) },
		confidence: 1,
	};
}

export function TrackedLegPicker({
	source,
	zh,
	onClose,
	onTracked,
}: {
	source: TrackedLegSource;
	zh: boolean;
	onClose: () => void;
	onTracked: (frames: TrackedLegFrame[]) => void;
}) {
	const { media, startTime, endTime, fps } = source;
	const canvas = useRef<HTMLCanvasElement>(null);
	const input = useRef<{ video: HTMLVideoElement; signal: AbortSignal } | null>(
		null
	);
	const [ready, setReady] = useState(false);
	const [marks, setMarks] = useState<Mark[]>([]);
	const [pointer, setPointer] = useState<Mark>();
	const [progress, setProgress] = useState<number>();
	const [error, setError] = useState("");
	const busy = progress !== undefined;
	const next = STEPS[marks.length]?.[zh ? 0 : 1];
	const unavailable = zh
		? "无法读取视频首帧，请检查本地素材"
		: "Cannot read the first frame. Check the local video.";
	useEffect(() => {
		setReady(false);
		setMarks([]);
		setProgress(undefined);
		setError("");
		const local = getVideoSource(media);
		if (local?.type !== "file") {
			setError(unavailable);
			return;
		}
		const controller = new AbortController();
		const { signal } = controller;
		const video = document.createElement("video");
		video.muted = true;
		video.crossOrigin = "anonymous";
		video.preload = "auto";
		const url = createObjectURL(local.file, "leg-tracking");
		const timeout = setTimeout(() => {
			setError(unavailable);
			controller.abort();
		}, 15000);
		const fail = () => {
			clearTimeout(timeout);
			setError(unavailable);
		};
		video.addEventListener(
			"loadedmetadata",
			() => {
				const span = Math.min(endTime, video.duration) - startTime;
				if (!(span > 0 && fps > 0)) return fail();
				// Match the motion tracker's midpoint so the marks seed the displayed frame.
				video.currentTime = startTime + Math.min(1 / fps, span) * 0.5;
			},
			{ signal }
		);
		video.addEventListener(
			"seeked",
			() => {
				const frame = canvas.current;
				const ctx = frame?.getContext("2d");
				if (!frame || !ctx || !video.videoWidth) return fail();
				const scale = Math.min(
					1,
					1440 / Math.max(video.videoWidth, video.videoHeight)
				);
				frame.width = Math.max(1, Math.round(video.videoWidth * scale));
				frame.height = Math.max(1, Math.round(video.videoHeight * scale));
				ctx.drawImage(video, 0, 0, frame.width, frame.height);
				clearTimeout(timeout);
				input.current = { video, signal };
				setReady(true);
			},
			{ once: true, signal }
		);
		video.addEventListener(
			"error",
			() => {
				if (video.src !== url && !input.current) video.src = url;
				else fail();
			},
			{ signal }
		);
		video.src = local.protocolSrc ?? url;
		return () => {
			controller.abort();
			clearTimeout(timeout);
			input.current = null;
			video.removeAttribute("src");
			video.load();
			revokeObjectURL(url);
		};
	}, [media, startTime, endTime, fps, unavailable]);

	const mark = ({ x, y }: Mark) => {
		if (!next || busy || !ready) return;
		if (marks.length % 3 !== 0 && y <= marks[marks.length - 1].y) {
			setError(
				zh ? "请从上往下标记同一条腿" : "Mark each leg from top to bottom."
			);
			return;
		}
		setError("");
		setMarks([...marks, { x, y }]);
	};
	const start = async () => {
		if (!input.current || busy || next) return;
		const { video, signal } = input.current;
		setProgress(0);
		setError("");
		try {
			const frames = await trackLegMotion({
				video,
				seed: {
					time: startTime,
					left: seedLeg({ marks, video }),
					right: seedLeg({ marks: marks.slice(3), video }),
				},
				endTime,
				fps,
				signal,
				onProgress: (fraction) => setProgress(Math.round(fraction * 100)),
			});
			if (!signal.aborted) onTracked(frames);
		} catch (cause) {
			if (signal.aborted) return;
			setProgress(undefined);
			setError(
				cause instanceof RangeError
					? zh
						? "请将视频裁剪到 18,000 帧以内"
						: "Trim this clip to 18,000 frames or fewer."
					: zh
						? "跟踪失败，请检查素材并重试"
						: "Tracking failed. Check the video and try again."
			);
		}
	};
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent className="max-w-3xl">
				<DialogHeader>
					<DialogTitle>{zh ? "标记双腿" : "Mark both legs"}</DialogTitle>
					<DialogDescription>
						{zh
							? "在同一人身上依次点选大腿上端、膝盖和脚踝的中心。可用方向键移动，回车确认。"
							: "Select the center of each upper thigh, knee and ankle on one person. Arrow keys move the pointer. Press Enter to place a mark."}
					</DialogDescription>
				</DialogHeader>
				<div aria-live="polite" className="text-sm font-medium">
					{busy
						? zh
							? `跟踪中 ${progress}%`
							: `Tracking ${progress}%`
						: next
							? `${marks.length + 1}/6 · ${next}`
							: zh
								? "双腿标记完成"
								: "Both legs marked"}
				</div>
				<button
					type="button"
					className="relative mx-auto block w-fit max-w-full cursor-crosshair focus-visible:ring-2 focus-visible:ring-ring"
					aria-label={next ?? (zh ? "标记完成" : "Marks complete")}
					data-testid="tracked-legs-frame"
					disabled={!ready || busy || !next}
					onKeyDown={(event) => {
						event.stopPropagation();
						if (!event.key.startsWith("Arrow")) return;
						event.preventDefault();
						const { width, height } =
							event.currentTarget.getBoundingClientRect();
						const step = event.shiftKey ? 10 : 1;
						const dx =
							Number(event.key === "ArrowRight") -
							Number(event.key === "ArrowLeft");
						const dy =
							Number(event.key === "ArrowDown") -
							Number(event.key === "ArrowUp");
						setPointer({
							x: Math.min(
								1,
								Math.max(0, (pointer?.x ?? 0.5) + (dx * step) / width)
							),
							y: Math.min(
								1,
								Math.max(0, (pointer?.y ?? 0.5) + (dy * step) / height)
							),
						});
					}}
					onClick={(event) => {
						if (event.detail === 0) {
							mark(pointer ?? { x: 0.5, y: 0.5 });
							return;
						}
						const { left, top, width, height } =
							event.currentTarget.getBoundingClientRect();
						setPointer(undefined);
						mark({
							x: (event.clientX - left) / width,
							y: (event.clientY - top) / height,
						});
					}}
				>
					<canvas ref={canvas} className="block max-h-[48vh] max-w-full" />
					{marks.map((point, index) => (
						<span
							key={STEPS[index][1]}
							aria-hidden="true"
							className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
							style={{
								left: `${point.x * 100}%`,
								top: `${point.y * 100}%`,
								backgroundColor: index < 3 ? "#0891b2" : "#ea580c",
							}}
						/>
					))}
					{pointer && next && (
						<span
							className="absolute size-3 -translate-x-1/2 -translate-y-1/2 border border-white ring-1 ring-black"
							style={{
								left: `${pointer.x * 100}%`,
								top: `${pointer.y * 100}%`,
							}}
							aria-hidden="true"
						/>
					)}
				</button>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						onClick={onClose}
						onKeyDown={(event) => event.stopPropagation()}
					>
						{zh ? "取消" : "Cancel"}
					</Button>
					<Button
						type="button"
						variant="outline"
						disabled={!marks.length || busy}
						onClick={() => {
							setMarks(marks.slice(0, -1));
							setError("");
						}}
						onKeyDown={(event) => event.stopPropagation()}
					>
						{zh ? "撤销上一个点" : "Undo last mark"}
					</Button>
					<Button
						type="button"
						disabled={!ready || !!next || busy}
						data-testid="tracked-legs-start"
						onClick={() => void start()}
						onKeyDown={(event) => event.stopPropagation()}
					>
						{zh ? "开始跟踪" : "Start tracking"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
