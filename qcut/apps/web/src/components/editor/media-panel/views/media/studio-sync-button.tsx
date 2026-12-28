import { type KeyboardEvent, useEffect, useState } from "react";
import {
	Check,
	CloudDownload,
	CloudAlert,
	CloudCheck,
	CloudOff,
	FolderOpen,
	Link2,
	Loader2,
	RefreshCw,
	Unlink2,
} from "lucide-react";
import type {
	AiStudioAPI,
	StudioCanvas,
	StudioSyncRequest,
	StudioSyncState,
} from "../../../../../../../../electron/ai-studio/contract";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useProjectStore } from "@/stores/project-store";
import { StudioAssets } from "./studio-assets";

// Keep the editor's playback shortcuts out of the dialog. Native buttons
// still synthesize exactly one click for keyboard activation.
function keepActivationLocal(event: KeyboardEvent<HTMLButtonElement>) {
	if (event.key === "Enter" || event.key === " ") event.stopPropagation();
}

function CanvasPicker({
	studio,
	bind,
	busy,
}: {
	studio: AiStudioAPI;
	bind: (id: string) => void;
	busy: boolean;
}) {
	const { t } = useTranslation();
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState("");
	const [items, setItems] = useState<StudioCanvas[]>();
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if (failed) return;
		let active = true;
		studio
			.listCanvases()
			.then((rows) => {
				if (active) setItems(rows);
			})
			.catch(() => {
				if (active) setFailed(true);
			});
		return () => {
			active = false;
		};
	}, [studio, failed]);
	const search = query.trim().toLowerCase();
	const matches = items?.filter(
		({ title, id }) =>
			title.toLowerCase().includes(search) || id.includes(search)
	);
	const id = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(search)
		? search
		: selected;
	return (
		<>
			<Input
				aria-label={t("studioSync.search")}
				placeholder={t("studioSync.search")}
				value={query}
				onChange={(event) => {
					setQuery(event.target.value);
					setSelected("");
				}}
			/>
			<div className="max-h-[42vh] min-h-20 overflow-y-auto divide-y rounded-md border text-sm">
				{failed ? (
					<div
						role="alert"
						className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
					>
						{t("studioSync.list")}
						<Button
							type="button"
							size="sm"
							variant="outline"
							onKeyDown={keepActivationLocal}
							onClick={() => setFailed(false)}
						>
							{t("aiStudio.retry")}
						</Button>
					</div>
				) : matches === undefined ? (
					<Loader2
						role="status"
						aria-label={t("aiStudio.loading")}
						className="mx-auto my-7 size-5 animate-spin"
					/>
				) : matches.length === 0 ? (
					<p className="p-4 text-muted-foreground">
						{id || t("studioSync.empty")}
					</p>
				) : (
					matches.map((item) => (
						<button
							key={item.id}
							type="button"
							aria-pressed={item.id === id}
							onKeyDown={keepActivationLocal}
							onClick={() => setSelected(item.id)}
							className="flex w-full gap-3 items-center text-left px-3 py-2 hover:bg-accent aria-pressed:bg-primary/10"
						>
							<span className="min-w-0 flex-1 truncate" title={item.title}>
								{item.title || item.id}
							</span>
							<span className="text-xs text-muted-foreground font-mono">
								{item.id.slice(0, 8)}
							</span>
							<Check
								aria-hidden
								className={cn(
									"size-4 text-primary",
									item.id !== id && "invisible"
								)}
							/>
						</button>
					))
				)}
			</div>
			<div className="flex justify-end">
				<Button
					type="button"
					disabled={!id || busy}
					onKeyDown={keepActivationLocal}
					onClick={() => bind(id)}
					data-testid="studio-sync-bind"
				>
					<Link2 aria-hidden />
					{t("studioSync.bind")}
				</Button>
			</div>
		</>
	);
}

export function StudioSyncButton({ studio }: { studio: AiStudioAPI }) {
	const projectId = useProjectStore((state) => state.loadedProjectId);
	if (!projectId) return null;
	return <SyncDialog key={projectId} projectId={projectId} studio={studio} />;
}

function SyncDialog({
	studio,
	projectId,
}: {
	studio: AiStudioAPI;
	projectId: string;
}) {
	const { t } = useTranslation();
	const [state, setState] = useState<StudioSyncState>();
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	useEffect(() => {
		let fresh = true;
		const unsubscribe = studio.onSyncState((next) => {
			if (next.projectId === projectId) {
				fresh = false;
				setState(next);
			}
		});
		studio
			.sync({ action: "status", projectId })
			.then((next) => {
				if (fresh) setState(next);
			})
			.catch(() => {
				if (fresh && open) setError(t("studioSync.sync"));
			});
		return () => {
			fresh = false;
			unsubscribe();
		};
	}, [open, projectId, studio, t]);

	async function command({
		action,
		cloudProjectId = state?.cloudProjectId,
	}: Omit<StudioSyncRequest, "projectId">) {
		setBusy(true);
		setError("");
		try {
			setState(await studio.sync({ projectId, cloudProjectId, action }));
		} catch {
			setError(t("studioSync.sync"));
		} finally {
			setBusy(false);
		}
	}

	const working = state?.status === "syncing";
	// Hold the previous key while a pass runs, so the asset list reloads once
	// when it settles. A failed pass keeps lastSync but has a new syncId.
	const settled = `${state?.lastSync ?? ""}:${state?.syncId ?? ""}`;
	const [refreshKey, setRefreshKey] = useState(settled);
	if (!working && refreshKey !== settled) setRefreshKey(settled);
	// The sync state only has a title after a sync in this session.
	const [listed, setListed] =
		useState<Pick<StudioSyncState, "cloudProjectId" | "title">>();
	const canvasTitle =
		(listed?.cloudProjectId === state?.cloudProjectId && listed?.title) ||
		state?.title;
	const problem = state?.status === "error" || state?.status === "partial";
	const Icon = working
		? Loader2
		: problem
			? CloudAlert
			: state?.status === "ready"
				? CloudCheck
				: state?.status === "paused"
					? CloudOff
					: CloudDownload;
	const message = state?.error
		? t(`studioSync.${state.error}`)
		: state?.status === "partial"
			? t("studioSync.partial", { count: state.issues ?? 0 })
			: state && state.status !== "error" && state.status !== "unbound"
				? t(`studioSync.${state.status}`)
				: "";
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				setError("");
			}}
		>
			<DialogTrigger asChild>
				<button
					type="button"
					className={cn(
						"grid size-8 shrink-0 place-items-center rounded-md hover:bg-accent text-muted-foreground",
						state?.autoSync && "text-primary",
						problem && "text-amber-500"
					)}
					title={[t("studioSync.title"), message].filter(Boolean).join(": ")}
					aria-label={t("studioSync.title")}
					data-testid="studio-sync-button"
				>
					<Icon
						aria-hidden
						className={cn("size-4", working && "animate-spin")}
					/>
				</button>
			</DialogTrigger>
			<DialogContent
				className="max-w-md min-w-0"
				scrollable={false}
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					if (event.target instanceof HTMLElement)
						event.target.querySelector<HTMLElement>("input, button")?.focus();
				}}
			>
				<div className="grid grid-cols-1 gap-4 min-w-0 p-5 max-h-[85vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle className="flex gap-2 items-center text-base pr-5">
							<CloudDownload className="size-4" aria-hidden />
							{t("studioSync.title")}
						</DialogTitle>
						<DialogDescription className="truncate" title={canvasTitle}>
							{state?.cloudProjectId
								? canvasTitle || state.cloudProjectId
								: t("studioSync.pick")}
						</DialogDescription>
					</DialogHeader>
					{state?.cloudProjectId ? (
						<>
							<div className="flex items-center justify-between gap-2 border-y py-3 text-sm">
								{t("studioSync.auto")}
								<Switch
									checked={state.autoSync}
									disabled={busy}
									aria-label={t("studioSync.auto")}
									data-testid="studio-sync-auto"
									onKeyDown={keepActivationLocal}
									onCheckedChange={(value) =>
										command({ action: value ? "resume" : "pause" })
									}
								/>
							</div>
							<div role="status" className="space-y-1.5 text-sm">
								<p
									className={cn(
										"flex items-center gap-2",
										problem && "text-amber-500"
									)}
								>
									<Icon
										aria-hidden
										className={cn("size-4 shrink-0", working && "animate-spin")}
									/>
									{message}
								</p>
								{state.lastSync && (
									<>
										<p>
											{t("studioSync.summary", {
												media: state.media ?? 0,
												sidecars: state.sidecars ?? 0,
											})}
										</p>
										<p className="text-muted-foreground text-xs">
											{t("studioSync.last", {
												time: new Date(state.lastSync).toLocaleString(),
												count: state.imported ?? 0,
											})}
										</p>
									</>
								)}
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Button
									variant="text"
									type="button"
									size="sm"
									disabled={busy}
									className="mr-auto px-0 text-muted-foreground"
									onKeyDown={keepActivationLocal}
									onClick={() => command({ action: "unbind" })}
									data-testid="studio-sync-unbind"
								>
									<Unlink2 aria-hidden />
									{t("studioSync.unbind")}
								</Button>
								<Button
									variant="outline"
									size="icon"
									className="size-8"
									type="button"
									aria-label={t("studioSync.folder")}
									title={t("studioSync.folder")}
									onKeyDown={keepActivationLocal}
									onClick={() =>
										studio
											.openSyncFolder(projectId)
											.catch(() => setError(t("studioSync.storage")))
									}
								>
									<FolderOpen aria-hidden />
								</Button>
								<Button
									type="button"
									size="sm"
									onKeyDown={keepActivationLocal}
									onClick={() => command({ action: "now" })}
									disabled={working || busy}
									data-testid="studio-sync-now"
								>
									<RefreshCw aria-hidden />
									{t("studioSync.now")}
								</Button>
							</div>
						</>
					) : (
						<CanvasPicker
							studio={studio}
							bind={(id) => command({ action: "bind", cloudProjectId: id })}
							busy={busy}
						/>
					)}
					{(error || (!state?.cloudProjectId && message)) && (
						<p role="alert" className="text-sm text-destructive">
							{error || message}
						</p>
					)}
					{state?.cloudProjectId && (
						<StudioAssets
							key={state.cloudProjectId}
							studio={studio}
							projectId={projectId}
							cloudProjectId={state.cloudProjectId}
							refreshKey={refreshKey}
							onTitle={(title) =>
								setListed({ cloudProjectId: state.cloudProjectId, title })
							}
						/>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
