import { useLayoutEffect, useState } from "react";
import { createLazyFileRoute, Link, Navigate } from "@tanstack/react-router";
import {
	ArrowLeft,
	ChevronLeft,
	ChevronRight,
	CloudOff,
	ExternalLink,
	House,
	LoaderCircle,
	RotateCw,
	Sparkles,
} from "lucide-react";
import type { StudioState } from "../../../../electron/ai-studio/contract";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n";

export const Route = createLazyFileRoute("/ai-studio")({
	component: AiStudioPage,
});

function AiStudioPage() {
	const studio = window.electronAPI?.aiStudio;
	const { t } = useTranslation();
	const [state, setState] = useState<StudioState>({
		status: "loading",
		canGoBack: false,
		canGoForward: false,
	});

	useLayoutEffect(() => {
		if (!studio) return;
		const unsubscribe = studio.onState(setState);
		studio.command("show");
		return () => {
			unsubscribe();
			studio.command("hide");
		};
	}, [studio]);

	if (!studio) return <Navigate to="/projects" replace />;
	const actions = [
		{ id: "back", icon: ChevronLeft, disabled: !state.canGoBack },
		{ id: "forward", icon: ChevronRight, disabled: !state.canGoForward },
		{ id: "reload", icon: RotateCw },
		{ id: "home", icon: House },
		{ id: "browser", icon: ExternalLink },
	] as const;
	return (
		<main className="flex h-screen flex-col overflow-hidden bg-background">
			<nav
				aria-label={t("aiStudio.title")}
				style={{ height: studio.toolbarHeight }}
				className="flex shrink-0 items-center gap-1 border-b px-3"
			>
				<Button asChild variant="text" className="px-2">
					<Link to="/projects" data-testid="ai-studio-projects">
						<ArrowLeft aria-hidden />
						{t("aiStudio.projects")}
					</Link>
				</Button>
				<div className="mx-2 h-4 w-px bg-border" />
				<h1 className="flex items-center gap-2 text-sm font-semibold">
					<Sparkles className="size-4 text-amber-500" aria-hidden />
					{t("aiStudio.title")}
				</h1>
				{state.status === "loading" && (
					<LoaderCircle
						role="status"
						aria-label={t("aiStudio.loading")}
						className="ml-2 size-4 animate-spin text-muted-foreground"
					/>
				)}
				<div className="flex-1" />
				{actions.map(({ id, icon: Icon, ...props }) => (
					<Button
						key={id}
						type="button"
						variant="text"
						size="icon"
						className="size-8 rounded-md hover:bg-muted"
						onClick={() => studio.command(id)}
						title={t(`aiStudio.${id}`)}
						aria-label={t(`aiStudio.${id}`)}
						{...props}
					>
						<Icon aria-hidden />
					</Button>
				))}
			</nav>
			{state.status === "failed" && (
				<div className="flex flex-1 flex-col items-center justify-center gap-4">
					<CloudOff className="size-8 text-muted-foreground" aria-hidden />
					<p role="alert" className="text-sm font-medium">
						{t("aiStudio.failed")}
					</p>
					<Button type="button" onClick={() => studio.command("reload")}>
						<RotateCw aria-hidden />
						{t("aiStudio.retry")}
					</Button>
				</div>
			)}
		</main>
	);
}
