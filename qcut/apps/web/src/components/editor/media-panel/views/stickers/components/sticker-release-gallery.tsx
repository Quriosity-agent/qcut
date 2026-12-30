"use client";

import { Loader2, Lock } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
	stickerLabReleaseGroupLabel,
	stickerLabReleaseMessage,
	type StickerLabReleaseImport,
} from "@/lib/stickers/sticker-lab-release";
import {
	useStickerLabReleaseStore,
	type StickerLabReleaseFailure,
} from "@/stores/sticker-lab-release-store";
import { StickerReleaseCard } from "./sticker-release-card";

function OpeningNotice({ percent }: { percent: number | null }) {
	return (
		<div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-xs text-muted-foreground">
			<p className="flex items-center gap-2" role="status">
				<Loader2 className="size-4 animate-spin" aria-hidden="true" />
				{percent === null ? "正在确认访问权限" : "正在载入贴纸目录"}
			</p>
			{percent !== null && (
				<div className="flex w-full max-w-40 items-center gap-2">
					<Progress value={percent} className="h-1" aria-label="目录载入进度" />
					<span className="tabular-nums">{percent}%</span>
				</div>
			)}
		</div>
	);
}

function FailureNotice({
	failure,
	onRetry,
	title,
}: {
	failure: StickerLabReleaseFailure;
	onRetry: () => void;
	title: string;
}) {
	return (
		<div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-xs text-muted-foreground">
			<Lock className="size-5" aria-hidden="true" />
			<div className="space-y-1" role="alert">
				<p className="font-medium text-foreground">{title}</p>
				<p>{stickerLabReleaseMessage({ code: failure.code })}</p>
				{failure.code === "invalid-index" && failure.detail && (
					<p className="break-all text-[10px]">{failure.detail}</p>
				)}
			</div>
			<Button type="button" variant="outline" size="sm" onClick={onRetry}>
				重试
			</Button>
		</div>
	);
}

function CategoryGrid({
	onSelect,
}: {
	onSelect: (options: StickerLabReleaseImport) => Promise<void>;
}) {
	const category = useStickerLabReleaseStore((state) =>
		state.categories.find(({ id }) => id === state.selectedCategoryId)
	);
	const items = useStickerLabReleaseStore((state) => state.items);
	const itemsFailure = useStickerLabReleaseStore((state) => state.itemsFailure);
	const selectCategory = useStickerLabReleaseStore(
		(state) => state.selectCategory
	);
	if (!category) {
		return (
			<div className="flex h-full items-center justify-center text-xs text-muted-foreground">
				暂无内部贴纸
			</div>
		);
	}

	return (
		<>
			<div
				className="flex h-9 shrink-0 items-center gap-2 border-b border-border/40 px-3"
				data-testid="sticker-release-header"
			>
				<span className="shrink-0 rounded bg-foreground/10 px-1.5 py-0.5 text-[10px]">
					{stickerLabReleaseGroupLabel(category)}
				</span>
				<span className="min-w-0 flex-1 truncate text-[11px] font-medium">
					{category.label}
				</span>
				<span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
					{category.itemCount} 个贴纸
				</span>
			</div>
			{category.restricted && (
				<div
					className="mx-2 mt-2 shrink-0 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-medium leading-snug text-amber-100/90"
					data-testid="sticker-release-policy"
				>
					可导出本地成片 · 原素材及工程包禁止导出、禁止二次分发
				</div>
			)}
			<div className="min-h-0 flex-1 overflow-y-auto p-2">
				{itemsFailure ? (
					<FailureNotice
						failure={itemsFailure}
						title="无法载入这个分类"
						onRetry={() => selectCategory({ categoryId: category.id })}
					/>
				) : items ? (
					<div
						className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2"
						data-testid="sticker-release-grid"
					>
						{items.map((item) => (
							<StickerReleaseCard
								key={item.id}
								item={item}
								onSelect={onSelect}
							/>
						))}
					</div>
				) : (
					<div
						className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground"
						role="status"
					>
						<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						正在载入分类
					</div>
				)}
			</div>
		</>
	);
}

/** Open only while it is on screen. Every visit confirms access again. */
export function StickerReleaseGallery({
	onSelect,
}: {
	onSelect: (options: StickerLabReleaseImport) => Promise<void>;
}) {
	const status = useStickerLabReleaseStore((state) => state.status);
	const percent = useStickerLabReleaseStore((state) => state.percent);
	const failure = useStickerLabReleaseStore((state) => state.failure);
	const open = useStickerLabReleaseStore((state) => state.open);
	const close = useStickerLabReleaseStore((state) => state.close);

	useEffect(() => {
		open();
		return close;
	}, [close, open]);

	return (
		<div
			className="flex h-full min-h-0 flex-col"
			data-testid="sticker-release-gallery"
		>
			{status === "open" ? (
				<CategoryGrid onSelect={onSelect} />
			) : status === "locked" && failure ? (
				<FailureNotice
					failure={failure}
					title="无法打开内部贴纸库"
					onRetry={open}
				/>
			) : (
				<OpeningNotice percent={percent} />
			)}
		</div>
	);
}
