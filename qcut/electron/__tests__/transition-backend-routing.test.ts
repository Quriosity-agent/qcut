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
	syncRendererMediaPresets({ nativeIds: segments.map(({ id }) => id) });
});

afterEach(() => {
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

it("distinguishes CLI aliases from catalog IDs and desktop auto-selection", async () => {
	const nativeId = "jianying-local-6724845717472416269";
	await expect(desktop({ presetId: nativeId })).resolves.toMatchObject({
		presetId: nativeId,
		backend: "independent",
	});
	await expect(cli({ preset: "dissolve" })).resolves.toMatchObject({
		data: { presetId: "dissolve" },
	});
	await expect(
		cli({ preset: "叠化", engine: "independent" })
	).resolves.toMatchObject({ data: { presetId: "dissolve" } });
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expect(cli({ preset: "叠化" })).rejects.toThrow(
		"Native runtime requested"
	);
	await expect(cli({ preset: nativeId })).rejects.toThrow(
		"Native runtime requested"
	);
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

it.each([
	{
		presetId: "move-left",
		localized: "左移",
		nativeId: "jianying-local-6726711499676455435",
		hostId: "move-left",
	},
	{
		presetId: "move-right",
		localized: "右移",
		nativeId: "jianying-local-6726711296063967748",
		hostId: "move-right",
	},
	{
		presetId: "page-flip",
		localized: "翻页",
		nativeId: "jianying-local-6747979085894390279",
		hostId: "page-turn",
	},
])("routes $presetId and its pinned lab selectors without overriding a native request", async ({
	presetId,
	localized,
	nativeId,
	hostId,
}) => {
	const ids = [localized, nativeId, nativeId.slice("jianying-local-".length)];
	const expected = { data: { backend: "independent", presetId: hostId } };
	await expect(cli({ preset: presetId })).resolves.toMatchObject(expected);
	await Promise.all(
		ids.map((preset) =>
			expect(cli({ preset, engine: "independent" })).resolves.toMatchObject(
				expected
			)
		)
	);
	if (process.platform === "darwin") {
		await Promise.all(
			ids.map((preset) =>
				expect(cli({ preset })).resolves.toMatchObject(expected)
			)
		);
	}
	expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
	await expect(
		cli({ preset: nativeId, engine: "jianying-local" })
	).rejects.toThrow("Native runtime requested");
});
