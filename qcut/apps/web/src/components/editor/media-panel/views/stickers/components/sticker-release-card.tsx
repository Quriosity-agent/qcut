"use client";

import type { StickerLabReleaseItem } from "@qcut/platform-core";
import {
	Check,
	CloudDownload,
	ImageIcon,
	Loader2,
	Play,
	RefreshCw,
} from "lucide-react";
import type { StickerLabReleaseImport } from "@/lib/stickers/sticker-lab-release";
import { cn } from "@/lib/utils";
import { useStickerLabReleaseStore } from "@/stores/sticker-lab-release-store";
import { clickOnSpace } from "./click-on-space";

function formatSize({ bytes }: { bytes: number }): string {
	const kilobytes = bytes / 1024;
	return kilobytes < 1024
		? `${Math.max(1, Math.round(kilobytes))} KB`
		: `${(kilobytes / 1024).toFixed(1)} MB`;
}

function CardBadge({
	hasFailed,
	isCached,
}: {
	hasFailed: boolean;
	isCached: boolean;
}) {
	return (
		<span
			className={cn(
				"pointer-events-none absolute bottom-1 right-1 flex size-5 items-center justify-center rounded bg-background/85",
				hasFailed
					? "text-destructive"
					: isCached
						? "text-emerald-300"
						: "text-muted-foreground"
			)}
		>
			{hasFailed ? (
				<RefreshCw className="size-3">
					<title>点击重试</title>
				</RefreshCw>
			) : isCached ? (
				<Check className="size-3">
					<title>已下载</title>
				</Check>
			) : (
				<CloudDownload className="size-3">
					<title>未下载</title>
				</CloudDownload>
			)}
		</span>
	);
}

export function StickerReleaseCard({
	item,
	onSelect,
}: {
	item: StickerLabReleaseItem;
	onSelect: (options: StickerLabReleaseImport) => Promise<void>;
}) {
	const job = useStickerLabReleaseStore((state) => state.jobs[item.id]);
	const addSticker = useStickerLabReleaseStore((state) => state.addSticker);
	const { cached: isCached, displayName, id, playback, thumbnail } = item;
	const isAnimated = playback.kind === "animated";
	const failure = job?.status === "failed" ? job.message : null;
	const runningJob = job && job.status !== "failed" ? job : null;
	const downloading = job?.status === "downloading" && !isCached;
	const phase = downloading ? "下载中" : "添加中";
	const progress =
		downloading && job.percent !== null ? `${job.percent}%` : null;
	const errorId = `sticker-release-error-${id}`;
	const description = [
		displayName,
		isAnimated ? "动画" : "静态",
		isCached
			? "已下载"
			: `点击下载 ${formatSize({ bytes: item.byteSize })} 并添加`,
	].join(" · ");

	return (
		<div className="min-w-0">
			<button
				type="button"
				className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-foreground/[0.06] transition-colors hover:bg-foreground/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
				title={description}
				aria-busy={runningJob !== null}
				aria-describedby={failure ? errorId : undefined}
				aria-label={`添加${displayName}到时间线`}
				data-testid="sticker-release-card"
				data-sticker-release-id={id}
				onClick={() => addSticker({ itemId: id, onImport: onSelect })}
				onKeyDown={clickOnSpace}
			>
				<img
					src={thumbnail}
					alt={displayName}
					className={cn(
						"size-full object-contain p-1.5",
						runningJob && "opacity-50"
					)}
					decoding="async"
					draggable={false}
				/>
				<span
					className={cn(
						"pointer-events-none absolute bottom-1 left-1 flex size-5 items-center justify-center rounded bg-background/85",
						isAnimated ? "text-emerald-300" : "text-muted-foreground"
					)}
				>
					{isAnimated ? (
						<Play className="size-3 fill-current">
							<title>动画贴纸</title>
						</Play>
					) : (
						<ImageIcon className="size-3">
							<title>静态贴纸</title>
						</ImageIcon>
					)}
				</span>
				{runningJob ? (
					<span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/50 text-[10px] tabular-nums">
						<Loader2 className="size-5 animate-spin" aria-hidden="true" />
						{progress ?? phase}
					</span>
				) : (
					<CardBadge hasFailed={failure !== null} isCached={isCached} />
				)}
			</button>
			<span className="sr-only" role="status">
				{runningJob && [displayName, phase, progress].filter(Boolean).join(" ")}
			</span>
			<p className="mt-1 truncate text-[10px] text-muted-foreground">
				{displayName}
			</p>
			{failure && (
				<p id={errorId} className="text-[9px] text-destructive" role="alert">
					{failure}
				</p>
			)}
		</div>
	);
}
