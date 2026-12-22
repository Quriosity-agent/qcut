import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@/test/test-utils";
import type { BeautyLabIndependentStatus } from "@/types/electron";
import { useIndependentPortraitStatus } from "../use-independent-portrait-status";

const ready: BeautyLabIndependentStatus = {
	available: true,
	provider: "qcut-independent-photo-v1",
	message: "ready",
	controls: ["body_adjust_StretchLeg"],
	makeupCards: [],
};

afterEach(() => Reflect.deleteProperty(window, "electronAPI"));

interface ObservationProps {
	state: ReturnType<typeof useIndependentPortraitStatus>;
	onCommit: (state: ReturnType<typeof useIndependentPortraitStatus>) => void;
}

function CapabilityObserver({ state, onCommit }: ObservationProps) {
	useEffect(() => onCommit(state), [onCommit, state]);
	return null;
}

function StatusHarness({
	enabled,
	onCommit,
}: {
	enabled: boolean;
	onCommit: ObservationProps["onCommit"];
}) {
	const state = useIndependentPortraitStatus({ enabled });
	return <CapabilityObserver state={state} onCommit={onCommit} />;
}

describe("independent portrait capability inspection", () => {
	it.each([
		["install", "安装美颜运行时与视频跟踪"],
		["custom", "自定义的美颜运行时和 Python 路径"],
	])("describes the %s action for a missing runtime", async (runtimeSetup, expected) => {
		const inspectIndependent = vi
			.fn()
			.mockResolvedValue({ ...ready, available: false, runtimeSetup });
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: { beautyLab: { inspectIndependent } },
		});
		const { result } = renderHook(() =>
			useIndependentPortraitStatus({ enabled: true })
		);
		await waitFor(() =>
			expect(result.current.status?.message).toContain(expected)
		);
	});
	it("refreshes the active panel and ignores late responses from earlier installations", async () => {
		let finish = () => {};
		let reject = () => {};
		const inspectIndependent = vi
			.fn()
			.mockReturnValueOnce(
				new Promise((resolve) => {
					finish = () => resolve({ ...ready, available: false });
				})
			)
			.mockReturnValueOnce(
				new Promise((_resolve, fail) => {
					reject = () => fail(new Error("stale runtime"));
				})
			)
			.mockResolvedValue({ ...ready, bodyVideo: true });
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: { beautyLab: { inspectIndependent } },
		});
		const installed = () => {
			window.dispatchEvent(new CustomEvent("qcut:beauty-runtime-installed"));
		};
		const { result, rerender, unmount } = renderHook(
			({ enabled }) => useIndependentPortraitStatus({ enabled }),
			{ initialProps: { enabled: true } }
		);
		act(installed);
		expect(result.current.loading).toBe(true);
		await act(async () => installed());
		expect(result.current.status?.bodyVideo).toBe(true);
		await act(async () => {
			finish();
			reject();
		});
		expect(result.current).toEqual({
			loading: false,
			error: null,
			status: { ...ready, bodyVideo: true },
		});
		rerender({ enabled: false });
		act(installed);
		expect(inspectIndependent).toHaveBeenCalledTimes(3);
		await act(async () => rerender({ enabled: true }));
		unmount();
		act(installed);
		expect(inspectIndependent).toHaveBeenCalledTimes(4);
	});

	it.each([
		{ previous: "ready" },
		{ previous: "missing inspector" },
	])("never exposes stale $previous state to child effects when re-enabled", async ({
		previous,
	}) => {
		if (previous === "ready") {
			Object.defineProperty(window, "electronAPI", {
				configurable: true,
				value: {
					beautyLab: { inspectIndependent: vi.fn().mockResolvedValue(ready) },
				},
			});
		}
		const observe = vi.fn<ObservationProps["onCommit"]>();
		const { rerender } = render(
			<StatusHarness enabled={true} onCommit={observe} />
		);
		await waitFor(() =>
			expect(observe).toHaveBeenLastCalledWith({
				status: previous === "ready" ? ready : null,
				error: previous === "ready" ? null : "Requires QCut Desktop",
				loading: false,
			})
		);
		rerender(<StatusHarness enabled={false} onCommit={observe} />);
		let finish: (status: BeautyLabIndependentStatus) => void = () => {};
		const inspectIndependent = vi.fn(
			() =>
				new Promise<BeautyLabIndependentStatus>((resolve) => {
					finish = resolve;
				})
		);
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: { beautyLab: { inspectIndependent } },
		});
		observe.mockClear();
		rerender(<StatusHarness enabled={true} onCommit={observe} />);
		expect(observe).toHaveBeenCalled();
		for (const [state] of observe.mock.calls) {
			expect(state).toEqual({ status: null, error: null, loading: true });
		}
		const current = { ...ready, controls: ["body_adjust_SlimWaist"] };
		await act(async () => finish(current));
		expect(observe).toHaveBeenLastCalledWith({
			status: current,
			error: null,
			loading: false,
		});
	});

	it("ignores a prior engine selection's late response", async () => {
		let finishOld: (status: BeautyLabIndependentStatus) => void = () => {};
		const inspectIndependent = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<BeautyLabIndependentStatus>((resolve) => {
						finishOld = resolve;
					})
			)
			.mockResolvedValueOnce({ ...ready, controls: ["body_adjust_SlimWaist"] });
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: { beautyLab: { inspectIndependent } },
		});
		const { result, rerender } = renderHook(
			({ enabled }) => useIndependentPortraitStatus({ enabled }),
			{ initialProps: { enabled: true } }
		);
		expect(result.current.loading).toBe(true);
		rerender({ enabled: false });
		expect(result.current.status).toBeNull();
		rerender({ enabled: true });
		await waitFor(() =>
			expect(result.current.status?.controls).toEqual(["body_adjust_SlimWaist"])
		);
		await act(async () => finishOld(ready));
		expect(result.current.status?.controls).toEqual(["body_adjust_SlimWaist"]);
		expect(inspectIndependent).toHaveBeenCalledTimes(2);
	});

	it("reports inspection failures without retaining stale capabilities", async () => {
		const inspectIndependent = vi
			.fn()
			.mockResolvedValueOnce(ready)
			.mockRejectedValueOnce(new Error("runtime removed"));
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: { beautyLab: { inspectIndependent } },
		});
		const { result, rerender } = renderHook(
			({ enabled }) => useIndependentPortraitStatus({ enabled }),
			{ initialProps: { enabled: true } }
		);
		await waitFor(() => expect(result.current.status?.available).toBe(true));
		rerender({ enabled: false });
		rerender({ enabled: true });
		expect(result.current.status).toBeNull();
		await waitFor(() => expect(result.current.error).toBe("runtime removed"));
		expect(result.current.status).toBeNull();
		expect(result.current.loading).toBe(false);
	});

	it("only needs desktop inspection when the independent engine is selected", () => {
		const { result, rerender } = renderHook(
			({ enabled }) => useIndependentPortraitStatus({ enabled }),
			{ initialProps: { enabled: false } }
		);
		expect(result.current.error).toBeNull();
		rerender({ enabled: true });
		expect(result.current.error).toBe("Requires QCut Desktop");
		expect(result.current.loading).toBe(false);
	});
});
