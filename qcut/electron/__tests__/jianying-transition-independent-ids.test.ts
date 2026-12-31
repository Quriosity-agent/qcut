import { expect, it, type TestContext, vi } from "vitest";
import { JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL } from "../jianying-transition/jianying-transition-contract.js";
import { setupJianyingTransitionIPC } from "../jianying-transition/jianying-transition-handler.js";
import { MEDIA_CATALOG } from "../native-pipeline/transitions/independent-catalog.js";
import {
	INDEPENDENT_TRANSITIONS,
	STANDARD_LAB_PRESETS,
	localOptionalIds,
	resolveIndependentPreset,
	resolveIndependentTimelinePreset,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets.js";
import type * as Runtime from "../native-pipeline/transitions/independent-runtime.js";

const { handle, host, installed, probe, verify, once } = vi.hoisted(() => ({
	handle:
		vi.fn<
			(
				channel: string,
				query: (event?: unknown, scope?: string) => unknown
			) => void
		>(),
	host: vi.fn<({ args }: { args: string[] }) => Promise<void>>(),
	installed: [] as string[],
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
		installedMediaIds: () => installed,
	})
);
// The real startup check finds a built host. Nothing is compiled or cached.
vi.mock("node:fs/promises", () => ({
	access: () => Promise.resolve(),
	readdir: () => Promise.resolve([]),
	readFile: () => Promise.resolve(""),
}));
vi.mock("../ffmpeg/paths.js", () => ({}));
vi.mock("../native-pipeline/transitions/transition-media.js", () => ({
	runProcess: host,
}));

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

const listIds = () => INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);

// Single renders use the first resolver, timeline cuts the second.
const resolveZoomBlur = () => [
	resolveIndependentPreset({ value: "zoom-blur" })?.id,
	resolveIndependentTimelinePreset({
		platform: "darwin",
		presetId: "zoom-blur",
		type: "zoom-blur",
		tuning: { intensity: 0.85 },
	})?.id,
];

const acceptAll = () => Promise.resolve();
const rejectLensRush = async ({ args }: { args: string[] }) => {
	if (args.includes("lens-rush")) throw new Error("Unsupported preset");
};

async function prepareStartupCheck({ onTestFinished }: TestContext) {
	const runtime = await vi.importActual<typeof Runtime>(
		"../native-pipeline/transitions/independent-runtime.js"
	);
	const lensRush = STANDARD_LAB_PRESETS.find(({ id }) => id === "lens-rush");
	const [effect, brokenEffect] = MEDIA_CATALOG.filter(
		(preset) => !STANDARD_LAB_PRESETS.includes(preset)
	);
	if (!lensRush || !brokenEffect) throw new Error("Missing optional presets");
	const previous = listIds();
	onTestFinished(() => {
		installed.length = 0;
		syncRendererMediaPresets({ nativeIds: previous });
	});
	installed.push(lensRush.nativeId, effect.nativeId, brokenEffect.nativeId);
	// A full inspection has rejected an effect that no standard card uses.
	syncRendererMediaPresets({
		nativeIds: localOptionalIds().filter((id) => id !== brokenEffect.nativeId),
	});
	const withHost = listIds();
	const withoutHost = withHost.filter((id) => id !== lensRush.nativeId);
	const check = runtime.verifyStandardTransitionIds;
	return { check, lensRush, withHost, withoutHost };
}

it("stops preview and export from using a host the startup check rejects", async (context) => {
	const { check, withoutHost } = await prepareStartupCheck(context);
	host.mockImplementation(rejectLensRush);
	await check();
	expect(resolveZoomBlur()).toEqual([undefined, undefined]);
	expect(listIds()).toEqual(withoutHost);
});

it("readmits a repaired standard host but no other rejected effect", async (context) => {
	const { check, withHost, withoutHost } = await prepareStartupCheck(context);
	syncRendererMediaPresets({ nativeIds: withoutHost });
	host.mockImplementation(rejectLensRush);
	await check();
	host.mockImplementation(acceptAll);
	await check();
	expect(resolveZoomBlur()).toEqual(["lens-rush", "lens-rush"]);
	expect(listIds()).toEqual(withHost);
});

it("keeps a newer full inspection when the startup check finishes late", async (context) => {
	const { check, lensRush, withHost, withoutHost } =
		await prepareStartupCheck(context);
	host.mockImplementation(rejectLensRush);
	const rejecting = check();
	// A full inspection ends with this call, here while the check is running.
	syncRendererMediaPresets({ nativeIds: withHost });
	expect(await rejecting).toContain(lensRush.nativeId);
	expect(listIds()).toEqual(withHost);

	host.mockImplementation(acceptAll);
	const accepting = check();
	syncRendererMediaPresets({ nativeIds: withoutHost });
	expect(await accepting).not.toContain(lensRush.nativeId);
	expect(listIds()).toEqual(withoutHost);
});
