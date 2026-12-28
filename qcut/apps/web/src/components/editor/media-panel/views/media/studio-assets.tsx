import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type {
	AiStudioAPI,
	StudioAssetList,
} from "../../../../../../../../electron/ai-studio/contract";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";
import { AssetNode, AssetVersionInfo } from "./studio-asset-node";

interface StudioAssetsProps {
	studio: AiStudioAPI;
	projectId: string;
	cloudProjectId: string;
	refreshKey: string;
	/** Receives the canvas title of each loaded list. */
	onTitle?: (title: string | undefined) => void;
}

// Editor shortcuts listen on document. Radix also selects on arrow keys from
// there, so arrows only move the focus here and Space saves a choice.
// Tab has to reach the dialog's focus trap.
function keepKeysLocal(event: KeyboardEvent<HTMLElement>) {
	if (event.key !== "Tab") event.stopPropagation();
}

export function StudioAssets(props: StudioAssetsProps) {
	return (
		<AssetPanel
			key={JSON.stringify([props.projectId, props.cloudProjectId])}
			{...props}
		/>
	);
}

function AssetPanel({
	studio,
	projectId,
	cloudProjectId,
	refreshKey,
	onTitle,
}: StudioAssetsProps) {
	const { t } = useTranslation();
	const titleId = useId();
	const [list, setList] = useState<StudioAssetList>();
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const mounted = useRef(false);
	const listRequest = useRef({ id: 0, active: false });

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	useEffect(
		() =>
			studio.onAssetsChanged((scope) => {
				if (
					scope.projectId === projectId &&
					scope.cloudProjectId === cloudProjectId
				)
					setAttempt((value) => value + 1);
			}),
		[studio, projectId, cloudProjectId]
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey and attempt request a new list, onTitle does not
	useEffect(() => {
		let current = true;
		listRequest.current = { id: listRequest.current.id + 1, active: true };
		setLoading(true);
		setFailed(false);
		studio
			.assets({ action: "list", projectId, cloudProjectId })
			.then((next) => {
				if (!current) return;
				setList(next);
				onTitle?.(next.title);
			})
			.catch(() => {
				if (current) setFailed(true);
			})
			.finally(() => {
				if (!current) return;
				listRequest.current.active = false;
				setLoading(false);
			});
		return () => {
			current = false;
		};
	}, [studio, projectId, cloudProjectId, refreshKey, attempt]);

	async function select({
		nodeId,
		assetId,
	}: {
		nodeId: string;
		assetId: string;
	}) {
		const { id, active } = listRequest.current;
		let response: StudioAssetList;
		try {
			response = await studio.assets({
				action: "select",
				projectId,
				cloudProjectId,
				nodeId,
				assetId,
			});
		} catch (error) {
			// The item may be gone, or a newer choice was kept: show what is true.
			if (mounted.current) setAttempt((value) => value + 1);
			throw error;
		}
		if (!mounted.current) return;
		const saved = response.nodes.find((node) => node.nodeId === nodeId);
		if (saved)
			setList(
				(previous) =>
					previous && {
						...previous,
						nodes: previous.nodes.map((node) =>
							node.nodeId === nodeId ? saved : node
						),
					}
			);
		// A list that overlapped the save can hold either state, so read it again.
		if (!saved || active || listRequest.current.id !== id)
			setAttempt((value) => value + 1);
	}

	return (
		<section
			aria-labelledby={titleId}
			aria-busy={loading}
			className="grid min-w-0 gap-2 border-t pt-3"
			onKeyDown={keepKeysLocal}
			data-testid="studio-assets"
		>
			<div className="space-y-1">
				<div className="flex items-center gap-2">
					<h3 id={titleId} className="text-sm font-medium">
						{t("studioAssets.title")}
					</h3>
					{loading && (
						<Loader2
							role="status"
							aria-label={t("studioAssets.loading")}
							className="size-3.5 animate-spin"
						/>
					)}
				</div>
				<p className="text-xs text-muted-foreground">
					{t("studioAssets.hint")}
				</p>
			</div>
			{failed && (
				<div
					role="alert"
					className="flex flex-wrap items-center justify-between gap-2 text-xs text-destructive"
				>
					{t("studioAssets.failed")}
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={() => setAttempt((value) => value + 1)}
					>
						{t("studioAssets.retry")}
					</Button>
				</div>
			)}
			{list && <AssetListView list={list} select={select} />}
		</section>
	);
}

function AssetListView({
	list,
	select,
}: {
	list: StudioAssetList;
	select: (choice: { nodeId: string; assetId: string }) => Promise<void>;
}) {
	const { t } = useTranslation();
	const ungroupedId = useId();
	const { nodes, ungrouped, unmatchedSubtitles, skipped, truncated } = list;
	if (!list.synced)
		return (
			<p className="text-sm text-muted-foreground">
				{t("studioAssets.unsynced")}
			</p>
		);
	const isEmpty = nodes.length === 0 && ungrouped.length === 0;
	const notices = [
		truncated && t("studioAssets.truncated"),
		skipped > 0 && t("studioAssets.skipped", { count: skipped }),
		unmatchedSubtitles.length > 0 &&
			t("studioAssets.unmatched", { count: unmatchedSubtitles.length }),
	].filter((notice) => notice !== false);
	return (
		<>
			{isEmpty ? (
				<p className="text-sm text-muted-foreground">
					{t("studioAssets.empty")}
				</p>
			) : (
				<div className="max-h-[42vh] min-w-0 divide-y overflow-y-auto rounded-md border">
					{nodes.map((node) => (
						<AssetNode key={node.nodeId} node={node} select={select} />
					))}
					{ungrouped.length > 0 && (
						<section
							aria-labelledby={ungroupedId}
							className="min-w-0 space-y-2 p-3"
						>
							<h4 id={ungroupedId} className="text-sm font-medium">
								{t("studioAssets.ungrouped")}
							</h4>
							<ul className="space-y-2">
								{ungrouped.map((version) => (
									<li key={version.assetId} className="flex min-w-0">
										<AssetVersionInfo version={version} />
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			)}
			{notices.length > 0 && (
				<ul className="space-y-0.5 text-xs text-muted-foreground">
					{notices.map((notice) => (
						<li key={notice}>{notice}</li>
					))}
				</ul>
			)}
		</>
	);
}
