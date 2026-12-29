import { expect, it, vi } from "vitest";
import { JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL } from "../jianying-transition/jianying-transition-contract.js";
import { setupJianyingTransitionIPC } from "../jianying-transition/jianying-transition-handler.js";
import {
	INDEPENDENT_TRANSITIONS,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets.js";

const { handle, probe } = vi.hoisted(() => ({
	handle: vi.fn<(channel: string, query: () => unknown) => void>(),
	probe: vi.fn(),
}));

vi.mock("electron", () => ({ ipcMain: { handle, on: vi.fn() } }));
vi.mock("../jianying-transition/render.js", () => ({}));
vi.mock("../jianying-transition/preview-cache.js", () => ({}));
vi.mock("../jianying-transition/timeline-preview-cache.js", () => ({}));
vi.mock("../jianying-transition/preview-source-authorization.js", () => ({}));
vi.mock("../jianying-transition/runtime-discovery.js", () => ({
	inspectJianyingTransitionRuntime: probe,
}));
vi.mock("../native-pipeline/transitions/independent-runtime.js", () => ({
	inspectIndependentRuntime: probe,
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
});
