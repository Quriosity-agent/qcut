import { useCallback, useEffect, useState, useRef } from "react";
import type { JianyingEffectRuntimeStatus } from "@/types/electron";

interface JianyingEffectRuntimeViewState {
	checking: boolean;
	status: JianyingEffectRuntimeStatus | null;
	error: string;
}

const DESKTOP_ONLY_MESSAGE = "特效实验室仅在 QCut 桌面版中可用。";

export function useJianyingEffectRuntime({
	enabled = true,
}: {
	enabled?: boolean;
} = {}) {
	const [backend, setBackend] = useState<"native" | "independent">("native");
	const generation = useRef(0);
	const activeBackend = useRef(backend);
	const [state, setState] = useState<JianyingEffectRuntimeViewState>({
		checking: true,
		status: null,
		error: "",
	});

	const selectBackend = useCallback(
		({ backend: next }: { backend: "native" | "independent" }) => {
			if (backend === next) return;
			generation.current++;
			setState({ checking: true, status: null, error: "" });
			activeBackend.current = next;
			setBackend(next);
		},
		[backend]
	);
	const refresh = useCallback(async () => {
		if (activeBackend.current !== backend) return null;
		const ticket = ++generation.current;
		const api = window.electronAPI?.jianyingEffects;
		if (!api) {
			setState({ checking: false, status: null, error: DESKTOP_ONLY_MESSAGE });
			return null;
		}
		setState((current) => ({ ...current, checking: true, error: "" }));
		try {
			const status =
				backend === "independent"
					? await api.status({ backend })
					: await api.status();
			if (ticket !== generation.current) return null;
			setState({ checking: false, status, error: "" });
			return status;
		} catch (cause) {
			if (ticket !== generation.current) return null;
			setState({
				checking: false,
				status: null,
				error: cause instanceof Error ? cause.message : String(cause),
			});
			return null;
		}
	}, [backend]);

	useEffect(() => {
		// The status probe reaches the local Jianying runtime, so the caller
		// decides when it may run — the hook now lives in the effects view,
		// which mounts long before anyone opens the lab.
		if (!enabled) return;
		void refresh();
		return () => {
			generation.current++;
		};
	}, [enabled, refresh]);

	return { ...state, refresh, backend, selectBackend };
}
