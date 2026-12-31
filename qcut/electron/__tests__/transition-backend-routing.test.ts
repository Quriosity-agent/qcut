import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { JIANYING_TRANSITIONS } from "../jianying-transition/jianying-transition-catalog";
import { renderDesktopTransition } from "../jianying-transition/render";
import { inspectJianyingTransitionRuntime } from "../jianying-transition/runtime-discovery";
import { handleTransitionRender } from "../native-pipeline/cli/cli-handlers-jianying-transitions";
import {
	INDEPENDENT_TRANSITIONS,
	resolveIndependentTimelinePreset,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets";
import { renderIndependentTransition } from "../native-pipeline/transitions/independent-render";

vi.mock("../jianying-transition/runtime-discovery", () => ({
	inspectJianyingTransitionRuntime: vi.fn(() => {
		throw new Error("Native runtime requested");
	}),
}));

vi.mock("../native-pipeline/transitions/independent-render", () => ({
	renderIndependentTransition: vi.fn(
		({ request }: { request: { presetId: string; outputPath: string } }) => ({
			...request,
			backend: "independent",
		})
	),
}));

const segments = JIANYING_TRANSITIONS.filter(
	({ runtimeKind }) => runtimeKind === "transition-segment"
);
const convergenceId = "jianying-local-7308666709932511753";
const originalIds = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform");

// Only the native path checks for readable inputs before asking for the runtime.
const inputs = { inputA: __filename, inputB: __filename };
const outputPath = `${__filename}.mp4`;

function cli({ preset, engine }: { preset: string; engine?: string }) {
	return handleTransitionRender(
		{
			...inputs,
			command: "transition-render",
			preset,
			engine,
			output: outputPath,
			outputDir: __dirname,
			saveIntermediates: false,
			verbose: false,
			quiet: true,
			json: true,
		},
		vi.fn()
	);
}

function desktop({ presetId }: { presetId: string }) {
	return renderDesktopTransition({
		request: { ...inputs, outputPath, presetId },
	});
}

beforeEach(() => {
	Object.defineProperty(process, "platform", { value: "darwin" });
	syncRendererMediaPresets({ nativeIds: segments.map(({ id }) => id) });
});

afterEach(() => {
	if (originalPlatform)
		Object.defineProperty(process, "platform", originalPlatform);
	syncRendererMediaPresets({ nativeIds: originalIds });
	vi.clearAllMocks();
});

it("covers every segment by version and identifies the desktop exception with all packs present", async () => {
	const automatic: string[] = [];
	const native: string[] = [];
	const presets = new Map(
		INDEPENDENT_TRANSITIONS.map((preset) => [preset.nativeId, preset])
	);
	expect(presets.size).toBe(INDEPENDENT_TRANSITIONS.length);
	expect(presets.size).toBe(segments.length);
	for (const { id, metadataMd5 } of segments) {
		const preset = presets.get(id);
		expect(preset?.packageHash, id).toBe(metadataMd5);
		const resolved = resolveIndependentTimelinePreset({
			presetId: id,
			packageHash: metadataMd5,
			engine: "jianying-local",
		});
		if (resolved) {
			expect(resolved).toBe(preset);
			automatic.push(id);
		} else {
			native.push(id);
		}
	}
	expect(native).toEqual([convergenceId]);
	expect(presets.get(convergenceId)?.id).toBe("seq-convergence");
	await Promise.all(automatic.map((presetId) => desktop({ presetId })));
	expect(
		vi
			.mocked(renderIndependentTransition)
			.mock.calls.map(([{ request }]) => request.presetId)
	).toEqual(automatic.map((id) => presets.get(id)?.id));
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expect(desktop({ presetId: convergenceId })).rejects.toThrow(
		"Native runtime requested"
	);
	await expect(
		cli({ preset: "seq-convergence", engine: "independent" })
	).resolves.toMatchObject({
		data: { backend: "independent", presetId: "seq-convergence" },
	});
});

it("keeps unmapped Lab names on the native CLI route by default", async () => {
	const nativeId = "jianying-local-7569159574792457498";
	await expect(desktop({ presetId: nativeId })).resolves.toMatchObject({
		presetId: nativeId,
		backend: "independent",
	});
	await expect(cli({ preset: "diagonal-scan" })).resolves.toMatchObject({
		data: { presetId: "diagonal-scan" },
	});
	await expect(
		cli({ preset: "故障斜扫", engine: "independent" })
	).resolves.toMatchObject({ data: { presetId: "diagonal-scan" } });
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expectNative({ selectors: ["故障斜扫", nativeId] });
});

it("fails closed for a missing independent pack while desktop checks the native route", async () => {
	const media = INDEPENDENT_TRANSITIONS.find(
		({ id }) => id === "ae-air-particles"
	);
	if (!media) throw new Error("Missing media fixture");
	syncRendererMediaPresets({ nativeIds: [] });
	await expect(
		cli({ preset: media.id, engine: "independent" })
	).rejects.toThrow(/Missing or incompatible local QCut media/);
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expect(desktop({ presetId: media.nativeId })).rejects.toThrow(
		"Native runtime requested"
	);
	expect(renderIndependentTransition).not.toHaveBeenCalled();
});

const stockRoutes = [
	["dissolve", "dissolve", "jianying-local-6724845717472416269"],
	["zoom-blur", "lens-rush", "jianying-local-7631878526341319979"],
	["page-flip", "page-turn", "jianying-local-6747979085894390279"],
	["move-left", "move-left", "jianying-local-6726711499676455435"],
	["move-right", "move-right", "jianying-local-6726711296063967748"],
	["dissolve-zoom-in", "dolly-fade", "jianying-local-7602154462643375402"],
	["additive-overlay", "overlay", "jianying-local-overlay"],
	["radial-burst", "radial-zoom", "jianying-local-radial"],
	["shake-zoom", "shake-zoom", "jianying-local-7260415521852494397"],
	[
		"memory-slide-down",
		"ae-memory-slide",
		"jianying-local-7309840407406318117",
	],
	["light-sweep", "seq-light-sweep", "jianying-local-7106765945305043463"],
	["mosaic-shuffle", "camera-rebuild", "jianying-local-7571680911138262298"],
	["circle-expand", "circle-mask-in", "jianying-local-6724850215364334083"],
	["blinds-sweep", "seq-blind-wipe", "jianying-local-blinds"],
	["curtain-open", "stage-open", "jianying-local-6750893890712113677"],
	["fold-unfold", "book-unfold", "jianying-local-7545797328058338586"],
].map(([presetId, hostId, nativeId]) => {
	const segment = segments.find(({ id }) => id === nativeId);
	if (!segment) throw new Error(`Missing Lab fixture for ${presetId}`);
	const labSelectors = [segment.localizedName, nativeId, segment.resourceId];
	const requests = [presetId, ...labSelectors].flatMap((preset) => [
		{ preset },
		{ preset, engine: "independent" },
	]);
	return { presetId, hostId, segment, labSelectors, requests };
});

function expectNative({
	selectors,
	engine,
}: {
	selectors: string[];
	engine?: string;
}) {
	return Promise.all(
		selectors.map((preset) =>
			expect(cli({ preset, engine }), preset).rejects.toThrow(
				"Native runtime requested"
			)
		)
	);
}

it.each(
	stockRoutes
)("routes $presetId and its Lab selectors to $hostId on macOS", async ({
	presetId,
	hostId,
	segment,
	labSelectors,
	requests,
}) => {
	const matches = INDEPENDENT_TRANSITIONS.filter(
		({ id, localizedName }) =>
			id === presetId || localizedName.trim() === segment.localizedName
	);
	expect(matches).toMatchObject([
		{ id: hostId, nativeId: segment.id, packageHash: segment.metadataMd5 },
	]);
	const expected = { data: { backend: "independent", presetId: hostId } };
	await Promise.all(
		requests.map((request) =>
			expect(cli(request), request.preset).resolves.toMatchObject(expected)
		)
	);
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expectNative({ selectors: labSelectors, engine: "jianying-local" });
	expect(renderIndependentTransition).toHaveBeenCalledTimes(requests.length);
});

const optionalRoutes = stockRoutes.filter(({ presetId }) =>
	["memory-slide-down", "light-sweep", "blinds-sweep"].includes(presetId)
);

it.each(
	optionalRoutes
)("reports missing media for $presetId without requesting a native runtime", async ({
	requests,
	labSelectors,
}) => {
	syncRendererMediaPresets({ nativeIds: [] });
	await Promise.all(
		requests.map((request) =>
			expect(cli(request), request.preset).rejects.toThrow(
				/Missing or incompatible local QCut media/
			)
		)
	);
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	expect(renderIndependentTransition).not.toHaveBeenCalled();
	await expectNative({ selectors: labSelectors, engine: "jianying-local" });
});

it("does not redirect the AI resource also named 叠化 to the stock dissolve", async () => {
	const ids = ["jianying-local-7546450297770528050", "7546450297770528050"];
	await Promise.all(
		ids.map((preset) =>
			expect(cli({ preset })).rejects.toThrow(/requires QCut AI/)
		)
	);
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	expect(renderIndependentTransition).not.toHaveBeenCalled();
});

it.each([
	{ platform: "linux" },
	{ platform: "win32" },
])("keeps Lab selectors native by default on $platform", async ({
	platform,
}) => {
	Object.defineProperty(process, "platform", { value: platform });
	const selectors = stockRoutes.flatMap(({ labSelectors }) => labSelectors);
	await expectNative({ selectors });
	expect(renderIndependentTransition).not.toHaveBeenCalled();
	await Promise.all(
		stockRoutes.map(({ presetId, hostId }) =>
			expect(
				cli({ preset: presetId, engine: "independent" })
			).resolves.toMatchObject({
				data: { backend: "independent", presetId: hostId },
			})
		)
	);
	syncRendererMediaPresets({ nativeIds: [] });
	await Promise.all(
		optionalRoutes.map(({ presetId }) =>
			expect(cli({ preset: presetId, engine: "independent" })).rejects.toThrow(
				/Missing or incompatible local QCut media/
			)
		)
	);
	expect(inspectJianyingTransitionRuntime).toHaveBeenCalledTimes(
		selectors.length
	);
});
