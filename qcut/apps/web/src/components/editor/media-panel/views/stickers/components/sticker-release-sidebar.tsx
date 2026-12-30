"use client";

import type { StickerLabReleaseCategory } from "@qcut/platform-core";
import { ChevronDown, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { stickerLabReleaseGroupLabel } from "@/lib/stickers/sticker-lab-release";
import { cn } from "@/lib/utils";
import { useStickerLabReleaseStore } from "@/stores/sticker-lab-release-store";
import { clickOnSpace } from "./click-on-space";
import { navigationButtonClass } from "./sticker-sidebar";

function CategoryGroup({
	categories,
	restricted,
}: {
	categories: StickerLabReleaseCategory[];
	restricted: boolean;
}) {
	const selectedCategoryId = useStickerLabReleaseStore(
		(state) => state.selectedCategoryId
	);
	const selectCategory = useStickerLabReleaseStore(
		(state) => state.selectCategory
	);
	const members = categories.filter(
		(category) => category.restricted === restricted
	);
	if (members.length === 0) return null;
	const headingId = `sticker-release-group-${restricted ? "reference" : "original"}`;
	return (
		<div
			role="group"
			className="mt-1 space-y-0.5"
			aria-labelledby={headingId}
			data-testid={headingId}
		>
			<p
				id={headingId}
				className="px-2 pt-1 text-[10px] font-medium text-foreground/80"
			>
				{stickerLabReleaseGroupLabel({ restricted })}
			</p>
			{members.map((category) => {
				const active = category.id === selectedCategoryId;
				return (
					<button
						key={category.id}
						type="button"
						className={navigationButtonClass({ active })}
						aria-label={`${category.label}，${category.itemCount} 个贴纸`}
						aria-pressed={active}
						data-testid={`sticker-release-category-${category.id}`}
						onClick={() => selectCategory({ categoryId: category.id })}
						onKeyDown={clickOnSpace}
					>
						<span className="min-w-0 flex-1 truncate whitespace-nowrap">
							{category.label}
						</span>
						<span className="shrink-0 text-[9px] tabular-nums text-muted-foreground">
							{category.itemCount}
						</span>
					</button>
				);
			})}
		</div>
	);
}

/**
 * Entry to the internal gallery. Absent unless this desktop version has one,
 * and its categories are listed only while the gallery is open.
 */
export function StickerReleaseSidebar({
	isActive,
	onOpen,
}: {
	isActive: boolean;
	onOpen: () => void;
}) {
	const [expanded, setExpanded] = useState(true);
	const isConfigured = useStickerLabReleaseStore((state) => state.isConfigured);
	const categories = useStickerLabReleaseStore((state) => state.categories);
	const checkConfigured = useStickerLabReleaseStore(
		(state) => state.checkConfigured
	);

	useEffect(() => {
		checkConfigured();
	}, [checkConfigured]);

	if (!isConfigured) return null;
	const hasCategories = isActive && categories.length > 0;
	return (
		<div
			className="border-b border-border/50 py-2"
			data-testid="sticker-release-entry"
		>
			<button
				type="button"
				className={cn(
					navigationButtonClass({ active: false }),
					isActive && "font-semibold text-primary"
				)}
				aria-expanded={hasCategories ? expanded : undefined}
				aria-label="内部贴纸库"
				aria-pressed={isActive}
				onClick={() => {
					if (hasCategories) {
						setExpanded((current) => !current);
						return;
					}
					setExpanded(true);
					onOpen();
				}}
				onKeyDown={clickOnSpace}
			>
				<Lock className="size-3.5 shrink-0" aria-hidden="true" />
				<span className="min-w-0 flex-1 truncate whitespace-nowrap">
					内部贴纸库
				</span>
				{hasCategories && (
					<ChevronDown
						className={cn(
							"size-3 shrink-0 transition-transform",
							!expanded && "-rotate-90"
						)}
						aria-hidden="true"
					/>
				)}
			</button>
			{hasCategories && expanded && (
				<>
					<CategoryGroup categories={categories} restricted />
					<CategoryGroup categories={categories} restricted={false} />
				</>
			)}
		</div>
	);
}
