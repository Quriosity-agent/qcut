import { expect, it, vi } from "vitest";
import { JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL } from "../jianying-transition/jianying-transition-contract.js";
import { setupJianyingTransitionIPC } from "../jianying-transition/jianying-transition-handler.js";
import {
	INDEPENDENT_TRANSITIONS,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets.js";

const { handle, probe, verify, once } = vi.hoisted(() => ({
	handle:
		vi.fn<
			(
				channel: string,
				query: (event?: unknown, scope?: string) => unknown
			) => void
		>(),
	probe: vi.fn(),
	verify: vi.fn<({ signal }: { signal: AbortSignal }) => Promise<string[]>>(),
	once: vi.fn<(name: string, listener: () => void) => void>(),
}));

vi.mock("electron", () => ({
	app: { once },
	ipcMain: { handle, on: vi.fn() },
}));
vi.mock("../jianying-transition/render.js", () => ({}));
vi.mock("../jianying-transition/preview-cache.js", () => ({}));
vi.mock("../jianying-transition/timeline-preview-cache.js", () => ({}));
vi.mock("../jianying-transition/preview-source-authorization.js", () => ({}));
vi.mock("../jianying-transition/runtime-discovery.js", () => ({
	inspectJianyingTransitionRuntime: probe,
}));
vi.mock("../native-pipeline/transitions/independent-runtime.js", () => ({
	inspectIndependentRuntime: probe,
	verifyStandardTransitionIds: verify,
}));
vi.mock(
	import("../native-pipeline/transitions/ae-media-catalog.js"),
	async (original) => ({
		...(await original()),
		installedMediaIds: () => [],
	})
);

it("returns current independent Lab IDs without probing either runtime", async ({
	onTestFinished,
}) => {
	const currentIds = () =>
		INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
	const nativeIds = currentIds();
	onTestFinished(() => syncRendererMediaPresets({ nativeIds }));
	syncRendererMediaPresets({ nativeIds: [] });
	setupJianyingTransitionIPC();
	const query = handle.mock.calls.find(
		([channel]) => channel === JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL
	)?.[1];
	if (!query) throw new Error("Missing independent ID handler");

	const builtins = currentIds();
	const optional = "jianying-local-7309840407406318117";
	expect(builtins).toContain("jianying-local-6726711499676455435");
	expect(builtins).not.toContain(optional);
	expect(await query()).toEqual(builtins);
	syncRendererMediaPresets({ nativeIds: [optional] });
	expect(await query()).toEqual([...builtins, optional]);
	syncRendererMediaPresets({ nativeIds: [] });
	expect(await query()).toEqual(builtins);
	expect(probe).not.toHaveBeenCalled();
	expect(verify).not.toHaveBeenCalled();
});

it("coalesces only pending standard checks and permits a retry after failure", async () => {
	handle.mockClear();
	setupJianyingTransitionIPC();
	const query = handle.mock.calls.find(
		([channel]) => channel === JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL
	)?.[1];
	if (!query) throw new Error("Missing independent ID handler");
	const standard = () => query(undefined, "verify-standard");
	verify
		.mockRejectedValueOnce(new Error("host unavailable"))
		.mockResolvedValue(["jianying-local-blinds"]);
	const first = standard();
	expect(standard()).toBe(first);
	await expect(first).rejects.toThrow("host unavailable");
	expect(verify).toHaveBeenCalledTimes(1);
	await expect(standard()).resolves.toEqual(["jianying-local-blinds"]);
	expect(verify).toHaveBeenCalledTimes(2);
	const { signal } = verify.mock.calls[1][0];
	expect(signal.aborted).toBe(false);
	const quit = once.mock.calls.at(-1);
	expect(quit?.[0]).toBe("will-quit");
	quit?.[1]();
	expect(signal.aborted).toBe(true);
	expect(probe).not.toHaveBeenCalled();
});
