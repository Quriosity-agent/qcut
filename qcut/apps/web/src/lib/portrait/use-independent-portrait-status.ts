import { useEffect, useState } from "react";
import type { BeautyLabIndependentStatus } from "@/types/electron";
import { onBeautyRuntimeInstalled } from "./independent-runtime-events";

interface IndependentPortraitRuntimeState {
	status: BeautyLabIndependentStatus | null;
	error: string | null;
	loading: boolean;
}

export function useIndependentPortraitStatus({
	enabled,
}: {
	enabled: boolean;
}) {
	const [state, setState] = useState<IndependentPortraitRuntimeState>({
		status: null,
		error: null,
		loading: enabled,
	});
	useEffect(() => {
		if (!enabled) return;
		let generation = 0;
		async function refresh() {
			const current = ++generation;
			setState({ status: null, error: null, loading: true });
			try {
				const inspect = window.electronAPI?.beautyLab?.inspectIndependent;
				if (!inspect) throw new Error("Requires QCut Desktop");
				const status = await inspect();
				if (current === generation)
					setState({ status, error: null, loading: false });
			} catch (error) {
				if (current === generation)
					setState({
						status: null,
						error: error instanceof Error ? error.message : String(error),
						loading: false,
					});
			}
		}
		const unsubscribe = onBeautyRuntimeInstalled({ refresh });
		void refresh();
		return () => {
			generation++;
			unsubscribe();
			setState({ status: null, error: null, loading: true });
		};
	}, [enabled]);
	return enabled ? state : { status: null, error: null, loading: false };
}
