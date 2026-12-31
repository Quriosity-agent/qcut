import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
	JianyingTransitionAPI,
	JianyingTransitionRuntimeStatus,
} from "@/types/electron";
import {
	INDEPENDENT_TRANSITIONS,
	syncRendererMediaPresets,
} from "../../../../../../../../../electron/native-pipeline/transitions/independent-presets";
import { useJianyingTransitionRuntime } from "../use-jianying-transition-runtime";

const originalNativeIds = INDEPENDENT_TRANSITIONS.map(
	({ nativeId }) => nativeId
);
const blinds = "jianying-local-blinds";
const circle = "jianying-local-6725767129519362573";

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function installRuntime({ platform = "darwin" } = {}) {
	const status: JianyingTransitionRuntimeStatus = {
		state: "app-missing",
		platform,
		appInstalled: false,
		bridgeReady: false,
		availableCount: 0,
		totalCount: 0,
		transitions: [],
		independentIds: [circle],
		message: "App unavailable",
	};
	const listIndependentIds = vi
		.fn<NonNullable<JianyingTransitionAPI["listIndependentIds"]>>()
		.mockResolvedValue([blinds]);
	const inspect = vi.fn(async () => status);
	vi.stubGlobal("electronAPI", {
		platform,
		jianyingTransitions: { listIndependentIds, inspect },
	});
	return { listIndependentIds, inspect, status };
}

describe("useJianyingTransitionRuntime", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		syncRendererMediaPresets({ nativeIds: originalNativeIds });
	});

	it("enables only verified IDs until the full inspection replaces them", async () => {
		const { listIndependentIds, inspect, status } = installRuntime();
		const standard = deferred<string[]>();
		const full = deferred<JianyingTransitionRuntimeStatus>();
		listIndependentIds.mockReturnValueOnce(standard.promise);
		inspect.mockReturnValueOnce(full.promise);
		const { result } = renderHook(() => useJianyingTransitionRuntime());

		expect(listIndependentIds).toHaveBeenCalledWith("verify-standard");
		expect(inspect).not.toHaveBeenCalled();
		expect(result.current.availableIds.size).toBe(0);
		await act(async () => standard.resolve([blinds]));
		expect(inspect).toHaveBeenCalledTimes(1);
		expect(result.current.checking).toBe(true);
		expect(result.current.availableIds).toEqual(new Set([blinds]));

		await act(async () => full.resolve(status));
		expect(result.current.checking).toBe(false);
		expect(result.current.availableIds).toEqual(new Set([circle]));
	});

	it("still inspects the catalog if early verification fails", async () => {
		const { listIndependentIds, inspect } = installRuntime();
		listIndependentIds.mockRejectedValueOnce(new Error("Verification failed"));
		const { result } = renderHook(() => useJianyingTransitionRuntime());
		await waitFor(() => expect(result.current.checking).toBe(false));
		expect(listIndependentIds).toHaveBeenCalledTimes(1);
		expect(inspect).toHaveBeenCalledTimes(1);
		expect(result.current.error).toBe("");
		expect(result.current.availableIds).toEqual(new Set([circle]));
	});

	it("keeps verified IDs when the full inspection fails", async () => {
		const { inspect } = installRuntime();
		inspect.mockRejectedValueOnce(new Error("Inspection failed"));
		const { result } = renderHook(() => useJianyingTransitionRuntime());
		await waitFor(() => expect(result.current.checking).toBe(false));
		expect(result.current.error).toBe("Inspection failed");
		expect(result.current.availableIds).toEqual(new Set([blinds]));
	});

	it.each([
		{ platform: "win32", enabled: true },
		{ platform: "darwin", enabled: false },
	])("skips early verification on $platform with enabled=$enabled", async ({
		platform,
		enabled,
	}) => {
		const { listIndependentIds, inspect } = installRuntime({ platform });
		const { result } = renderHook(() =>
			useJianyingTransitionRuntime({ enabled })
		);
		await waitFor(() => expect(result.current.checking).toBe(false));
		expect(listIndependentIds).not.toHaveBeenCalled();
		expect(inspect).toHaveBeenCalledTimes(enabled ? 1 : 0);
	});
});
