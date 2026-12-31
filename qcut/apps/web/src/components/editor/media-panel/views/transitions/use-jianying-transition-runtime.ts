import { syncRendererMediaPresets } from "../../../../../../../../electron/native-pipeline/transitions/independent-presets";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { JianyingTransitionRuntimeStatus } from "@/types/electron";

interface JianyingTransitionRuntimeViewState {
	checking: boolean;
	verifiedIds?: string[];
	status: JianyingTransitionRuntimeStatus | null;
	error: string;
}

export function useJianyingTransitionRuntime({
	enabled = true,
}: {
	enabled?: boolean;
} = {}) {
	const [state, setState] = useState<JianyingTransitionRuntimeViewState>({
		checking: enabled,
		status: null,
		error: "",
	});
	const refresh = useCallback(async () => {
		const api = window.electronAPI?.jianyingTransitions;
		if (!api) {
			syncRendererMediaPresets({ nativeIds: [] });
			setState({
				checking: false,
				status: null,
				error: "剪映本机转场仅在 QCut 桌面版中可用。",
			});
			return null;
		}
		setState((current) => ({ ...current, checking: true, error: "" }));
		let verifiedIds: string[] = [];
		if (window.electronAPI?.platform === "darwin" && api.listIndependentIds) {
			try {
				verifiedIds = await api.listIndependentIds("verify-standard");
				setState((current) => ({ ...current, verifiedIds }));
			} catch {
				// The full check can still isolate an unavailable recipe.
			}
		}
		try {
			const status = await api.inspect();
			if (status.independentIds) {
				syncRendererMediaPresets({ nativeIds: status.independentIds });
			}
			const count = status.independentIds?.length ?? 0;
			const summary = count
				? {
						...status,
						message: `QCut 自研可用 ${count} 项 · ${status.message}`,
					}
				: status;
			setState({ checking: false, status: summary, error: "" });
			return summary;
		} catch (cause) {
			// A failed Lab inspection tells us nothing about the local QCut catalog.
			setState({
				verifiedIds,
				checking: false,
				status: null,
				error: cause instanceof Error ? cause.message : String(cause),
			});
			return null;
		}
	}, []);

	useEffect(() => {
		if (enabled) void refresh();
	}, [enabled, refresh]);

	const availableIds = useMemo(() => {
		const ids = new Set(state.status?.independentIds ?? []);
		for (const id of state.verifiedIds ?? []) ids.add(id);
		if (state.status?.appInstalled && state.status.bridgeReady) {
			for (const transition of state.status.transitions) {
				if (transition.available) ids.add(transition.id);
			}
		}
		return ids;
	}, [state.status, state.verifiedIds]);

	return { ...state, availableIds, refresh };
}
