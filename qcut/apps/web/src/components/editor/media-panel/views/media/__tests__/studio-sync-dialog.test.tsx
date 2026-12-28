import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
	AiStudioAPI,
	StudioAssetList,
	StudioAssetsScope,
	StudioSyncState,
} from "../../../../../../../../../electron/ai-studio/contract";
import { useLocaleStore } from "@/stores/locale-store";
import { StudioSyncButton } from "../studio-sync-button";

vi.mock("@/stores/project-store", () => ({
	useProjectStore: <T,>(selector: (state: { loadedProjectId: string }) => T) =>
		selector({ loadedProjectId: "project-1" }),
}));

const CANVAS = "11111111-1111-4111-8111-111111111111";
const OTHER_CANVAS = "22222222-2222-4222-8222-222222222222";
const SCOPE = { projectId: "project-1", cloudProjectId: CANVAS };

function assetList({
	chosen,
	title,
}: {
	chosen?: string;
	title?: string;
} = {}): StudioAssetList {
	return {
		...SCOPE,
		title,
		synced: true,
		nodes: [
			{
				nodeId: "node-1",
				selection: chosen
					? { state: "selected", assetId: chosen }
					: { state: "none" },
				versions: ["asset-a", "asset-b"].map((assetId) => ({
					assetId,
					type: "video",
					category: "generated",
					mediaId: `media-${assetId}`,
					name: assetId,
					selected: assetId === chosen,
					subtitles: [],
				})),
			},
		],
		ungrouped: [],
		unmatchedSubtitles: [],
		skipped: 0,
		truncated: false,
	};
}

/** Opens the dialog of a canvas that is paused, as after a restart. */
async function openPaused(list: StudioAssetList) {
	const assets = vi.fn<AiStudioAPI["assets"]>().mockResolvedValue(list);
	const syncListeners = new Set<(state: StudioSyncState) => void>();
	const changeListeners = new Set<(scope: StudioAssetsScope) => void>();
	const paused: StudioSyncState = {
		...SCOPE,
		autoSync: false,
		status: "paused",
	};
	const studio: AiStudioAPI = {
		assets,
		onAssetsChanged: (listener) => {
			changeListeners.add(listener);
			return () => changeListeners.delete(listener);
		},
		onLibraryRequest: () => () => undefined,
		setSyncProject: vi.fn(),
		sync: vi.fn(async () => paused),
		onSyncState: (listener) => {
			syncListeners.add(listener);
			return () => syncListeners.delete(listener);
		},
		listCanvases: vi.fn(async () => []),
		openSyncFolder: vi.fn(async () => undefined),
		toolbarHeight: 48,
		onOpen: () => () => undefined,
		command: vi.fn(),
		onState: () => () => undefined,
	};
	render(<StudioSyncButton studio={studio} />);
	fireEvent.click(screen.getByTestId("studio-sync-button"));
	await screen.findAllByRole("radio");
	return {
		assets,
		changeListeners,
		emitChange: (scope: StudioAssetsScope) =>
			act(async () => {
				for (const listener of changeListeners) listener(scope);
			}),
		emitSync: (state: Partial<StudioSyncState>) =>
			act(async () => {
				for (const listener of syncListeners) listener({ ...paused, ...state });
			}),
	};
}

const radio = (name: string) => screen.getByRole("radio", { name });

beforeEach(() => {
	useLocaleStore.getState().setLocale({ locale: "en" });
});

afterEach(() => {
	useLocaleStore.getState().setLocale({ locale: "zh" });
});

describe("a choice saved outside the open dialog", () => {
	it("shows up without reopening and only for the same canvas", async () => {
		const { assets, emitChange, changeListeners } = await openPaused(
			assetList()
		);
		expect(radio("asset-b")).not.toBeChecked();
		assets.mockResolvedValue(assetList({ chosen: "asset-b" }));

		await emitChange({ ...SCOPE, projectId: "project-2" });
		await emitChange({ ...SCOPE, cloudProjectId: OTHER_CANVAS });
		expect(assets).toHaveBeenCalledTimes(1);

		await emitChange(SCOPE);
		await waitFor(() => expect(radio("asset-b")).toBeChecked());
		expect(assets).toHaveBeenCalledTimes(2);
		expect(assets).toHaveBeenLastCalledWith({ action: "list", ...SCOPE });

		fireEvent.keyDown(radio("asset-b"), { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(changeListeners.size).toBe(0);
	});

	it("wins over a list that was read before it", async () => {
		const { assets, emitChange } = await openPaused(assetList());
		let finish: (list: StudioAssetList) => void = () => undefined;
		assets
			.mockReturnValueOnce(
				new Promise((resolve) => {
					finish = resolve;
				})
			)
			.mockResolvedValueOnce(assetList({ chosen: "asset-b" }));
		await emitChange(SCOPE);
		await emitChange(SCOPE);
		await waitFor(() => expect(radio("asset-b")).toBeChecked());
		await act(async () => finish(assetList({ chosen: "asset-a" })));
		expect(radio("asset-b")).toBeChecked();
	});
});

describe("the canvas title in the dialog", () => {
	const description = () => screen.getByRole("dialog");

	it("comes from the offline list while the sync state has none", async () => {
		await openPaused(assetList({ title: "Offline canvas" }));
		expect(description()).toHaveAccessibleDescription("Offline canvas");
	});

	it("falls back to the canvas ID", async () => {
		await openPaused(assetList());
		expect(description()).toHaveAccessibleDescription(CANVAS);
	});

	it("does not carry over to another canvas", async () => {
		const { assets, emitSync } = await openPaused(
			assetList({ title: "Offline canvas" })
		);
		assets.mockReturnValue(new Promise(() => undefined));
		await emitSync({ cloudProjectId: OTHER_CANVAS });
		expect(description()).toHaveAccessibleDescription(OTHER_CANVAS);
	});
});
