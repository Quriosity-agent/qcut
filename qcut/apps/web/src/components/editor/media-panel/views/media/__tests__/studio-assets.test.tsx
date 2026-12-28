import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
	AiStudioAPI,
	StudioAssetList,
	StudioAssetNode,
	StudioAssetVersion,
	StudioSubtitle,
	StudioSyncState,
} from "../../../../../../../../../electron/ai-studio/contract";
import { translate } from "@/lib/i18n";
import {
	SUPPORTED_LOCALES,
	TRANSLATIONS,
	type TranslationKey,
} from "@/lib/i18n/translations";
import { useLocaleStore } from "@/stores/locale-store";
import { StudioAssets } from "../studio-assets";
import { StudioSyncButton } from "../studio-sync-button";

vi.mock("@/stores/project-store", () => ({
	useProjectStore: <T,>(selector: (state: { loadedProjectId: string }) => T) =>
		selector({ loadedProjectId: "project-1" }),
}));

const PROJECT = "project-1";
const CANVAS = "11111111-1111-4111-8111-111111111111";
const OTHER_CANVAS = "22222222-2222-4222-8222-222222222222";
const LIST_REQUEST = {
	action: "list",
	projectId: PROJECT,
	cloudProjectId: CANVAS,
};

const STUDIO_ASSET_KEYS = [
	"studioAssets.title",
	"studioAssets.hint",
	"studioAssets.loading",
	"studioAssets.empty",
	"studioAssets.unsynced",
	"studioAssets.failed",
	"studioAssets.retry",
	"studioAssets.saveFailed",
	"studioAssets.result",
	"studioAssets.upload",
	"studioAssets.generated",
	"studioAssets.notImported",
	"studioAssets.unavailable",
	"studioAssets.noChoice",
	"studioAssets.ungrouped",
	"studioAssets.subtitles",
	"studioAssets.subtitleSource",
	"studioAssets.subtitleUnknown",
	"studioAssets.subtitleMissing",
	"studioAssets.unmatched",
	"studioAssets.skipped",
	"studioAssets.truncated",
] as const satisfies readonly TranslationKey[];

function en(key: TranslationKey, values?: Record<string, string | number>) {
	return translate({ locale: "en", key, values });
}

function subtitle(overrides: Partial<StudioSubtitle> = {}): StudioSubtitle {
	return {
		assetId: "subtitle-source",
		file: "subtitles-source.srt",
		role: "source",
		available: true,
		...overrides,
	};
}

function version(
	overrides: Partial<StudioAssetVersion> = {}
): StudioAssetVersion {
	return {
		assetId: "asset-a",
		type: "video",
		category: "generated",
		mediaId: "media-a",
		resultIndex: 1,
		name: "first.mp4",
		selected: false,
		subtitles: [],
		...overrides,
	};
}

const FIRST = version();
const SECOND = version({
	assetId: "asset-b",
	mediaId: "media-b",
	resultIndex: 2,
	name: "second.mp4",
});

function node({
	chosen,
	...overrides
}: Partial<StudioAssetNode> & { chosen?: string } = {}): StudioAssetNode {
	return {
		nodeId: "node-1",
		label: "Opening shot",
		selection: chosen
			? { state: "selected", assetId: chosen }
			: { state: "none" },
		versions: [FIRST, SECOND].map((item) => ({
			...item,
			selected: item.assetId === chosen,
		})),
		...overrides,
	};
}

function assetList(overrides: Partial<StudioAssetList> = {}): StudioAssetList {
	return {
		projectId: PROJECT,
		cloudProjectId: CANVAS,
		synced: true,
		nodes: [node()],
		ungrouped: [],
		unmatchedSubtitles: [],
		skipped: 0,
		truncated: false,
		...overrides,
	};
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: Error) => void;
	const promise = new Promise<T>((onResolve, onReject) => {
		resolve = onResolve;
		reject = onReject;
	});
	return { promise, resolve, reject };
}

function createStudio({
	syncState = { projectId: PROJECT, autoSync: false, status: "unbound" },
}: {
	syncState?: StudioSyncState;
} = {}) {
	const assets = vi.fn<AiStudioAPI["assets"]>();
	const listeners = new Set<(state: StudioSyncState) => void>();
	const studio: AiStudioAPI = {
		assets,
		onAssetsChanged: () => () => undefined,
		onLibraryRequest: () => () => undefined,
		setSyncProject: vi.fn(),
		sync: vi.fn(async () => syncState),
		onSyncState: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		listCanvases: vi.fn(async () => []),
		openSyncFolder: vi.fn(async () => undefined),
		toolbarHeight: 48,
		onOpen: () => () => undefined,
		command: vi.fn(),
		onState: () => () => undefined,
	};
	function emit(state: StudioSyncState) {
		act(() => {
			for (const listener of listeners) listener(state);
		});
	}
	return { studio, assets, emit };
}

function panel({
	studio,
	projectId = PROJECT,
	cloudProjectId = CANVAS,
	refreshKey = "sync-1",
}: {
	studio: AiStudioAPI;
	projectId?: string;
	cloudProjectId?: string;
	refreshKey?: string;
}) {
	return (
		<StudioAssets
			studio={studio}
			projectId={projectId}
			cloudProjectId={cloudProjectId}
			refreshKey={refreshKey}
		/>
	);
}

async function renderList(list: StudioAssetList) {
	const { studio, assets } = createStudio();
	assets.mockResolvedValueOnce(list);
	const view = render(panel({ studio }));
	await waitFor(() =>
		expect(screen.queryByRole("status")).not.toBeInTheDocument()
	);
	return { studio, assets, view };
}

function radio(name: string) {
	return screen.getByRole("radio", { name });
}

beforeEach(() => {
	useLocaleStore.getState().setLocale({ locale: "en" });
});

afterEach(() => {
	useLocaleStore.getState().setLocale({ locale: "zh" });
});

describe("StudioAssets list states", () => {
	it("announces loading, then lists the bound canvas", async () => {
		const { studio, assets } = createStudio();
		const request = deferred<StudioAssetList>();
		assets.mockReturnValueOnce(request.promise);
		render(panel({ studio }));

		const region = screen.getByRole("region", {
			name: en("studioAssets.title"),
		});
		expect(region).toHaveAttribute("aria-busy", "true");
		expect(
			screen.getByRole("status", { name: en("studioAssets.loading") })
		).toBeInTheDocument();
		expect(screen.queryByText(en("studioAssets.empty"))).toBeNull();

		await act(async () => request.resolve(assetList()));
		expect(region).toHaveAttribute("aria-busy", "false");
		expect(screen.queryByRole("status")).toBeNull();
		expect(screen.getAllByRole("radio")).toHaveLength(2);
		expect(assets.mock.calls).toEqual([[LIST_REQUEST]]);
	});

	it("tells an unsynced canvas from an empty one", async () => {
		const { view } = await renderList(assetList({ synced: false, nodes: [] }));
		expect(screen.getByText(en("studioAssets.unsynced"))).toBeInTheDocument();
		expect(screen.queryByText(en("studioAssets.empty"))).toBeNull();
		view.unmount();

		await renderList(assetList({ nodes: [] }));
		expect(screen.getByText(en("studioAssets.empty"))).toBeInTheDocument();
		expect(screen.queryByText(en("studioAssets.unsynced"))).toBeNull();
	});

	it("reports a failed load and recovers on retry", async () => {
		const { studio, assets } = createStudio();
		assets
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce(assetList());
		render(panel({ studio }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			en("studioAssets.failed")
		);
		expect(screen.queryByRole("status")).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: en("studioAssets.retry") })
		);

		expect(await screen.findAllByRole("radio")).toHaveLength(2);
		expect(screen.queryByRole("alert")).toBeNull();
		expect(assets.mock.calls).toEqual([[LIST_REQUEST], [LIST_REQUEST]]);
	});

	it("shows nodes, result numbers, provenance and the saved choice", async () => {
		await renderList(
			assetList({
				nodes: [
					node({ chosen: "asset-b" }),
					node({
						nodeId: "node-without-label",
						label: undefined,
						versions: [
							version({
								assetId: "asset-c",
								category: "upload",
								resultIndex: undefined,
								name: "reference.png",
								type: "image",
							}),
						],
					}),
				],
			})
		);

		const opening = screen.getByRole("radiogroup", { name: "Opening shot" });
		expect(within(opening).getAllByRole("radio")).toHaveLength(2);
		expect(radio("Result 1 first.mp4")).not.toBeChecked();
		expect(radio("Result 2 second.mp4")).toBeChecked();
		expect(radio("Result 2 second.mp4")).toHaveAccessibleDescription(
			new RegExp(en("studioAssets.generated"))
		);

		const unlabelled = screen.getByRole("radiogroup", {
			name: "node-without-label",
		});
		expect(unlabelled).toHaveAccessibleDescription(en("studioAssets.noChoice"));
		expect(
			within(unlabelled).getByRole("radio", { name: "reference.png" })
		).toHaveAccessibleDescription(new RegExp(en("studioAssets.upload")));
	});

	it("shows each subtitle's language, file and missing state", async () => {
		await renderList(
			assetList({
				nodes: [
					node({
						versions: [
							version({
								subtitles: [
									subtitle(),
									subtitle({
										assetId: "subtitle-en",
										file: "subtitles-en.srt",
										role: "translation",
										language: "en",
									}),
									subtitle({
										assetId: "subtitle-other",
										file: "notes.srt",
										role: "unknown",
										available: false,
									}),
								],
							}),
						],
					}),
				],
			})
		);

		const subtitles = screen.getByRole("list", {
			name: en("studioAssets.subtitles"),
		});
		const [source, translation, unknown] =
			within(subtitles).getAllByRole("listitem");
		expect(source).toHaveTextContent(en("studioAssets.subtitleSource"));
		expect(source).toHaveTextContent("subtitles-source.srt");
		expect(within(translation).getByText("en")).toBeInTheDocument();
		expect(translation).toHaveTextContent("subtitles-en.srt");
		expect(translation).not.toHaveTextContent(
			en("studioAssets.subtitleMissing")
		);
		expect(unknown).toHaveTextContent(en("studioAssets.subtitleUnknown"));
		expect(unknown).toHaveTextContent(en("studioAssets.subtitleMissing"));
	});

	it("lists media without a node but offers no choice for it", async () => {
		await renderList(
			assetList({
				nodes: [],
				ungrouped: [version({ name: "loose.mp4" })],
				unmatchedSubtitles: [subtitle()],
				skipped: 3,
				truncated: true,
			})
		);

		const ungrouped = screen.getByRole("region", {
			name: en("studioAssets.ungrouped"),
		});
		expect(within(ungrouped).getByText("loose.mp4")).toBeInTheDocument();
		expect(screen.queryByRole("radio")).toBeNull();
		expect(screen.queryByText(en("studioAssets.empty"))).toBeNull();
		for (const notice of [
			en("studioAssets.unmatched", { count: 1 }),
			en("studioAssets.skipped", { count: 3 }),
			en("studioAssets.truncated"),
		]) {
			expect(screen.getByText(notice)).toBeInTheDocument();
		}
	});
});

describe("StudioAssets version choice", () => {
	it("saves one choice and shows the version the main process returned", async () => {
		const otherNode = node({
			nodeId: "node-2",
			label: "Closing shot",
			versions: [
				version({
					assetId: "asset-z",
					name: "closing.mp4",
					selected: true,
				}),
			],
			selection: { state: "selected", assetId: "asset-z" },
		});
		const { assets } = await renderList(
			assetList({ nodes: [node({ chosen: "asset-a" }), otherNode] })
		);
		const save = deferred<StudioAssetList>();
		assets.mockReturnValueOnce(save.promise);

		fireEvent.click(radio("Result 2 second.mp4"));
		fireEvent.click(radio("Result 2 second.mp4"));
		expect(radio("Result 1 first.mp4")).toBeChecked();
		expect(assets.mock.calls).toEqual([
			[LIST_REQUEST],
			[
				{
					action: "select",
					projectId: PROJECT,
					cloudProjectId: CANVAS,
					nodeId: "node-1",
					assetId: "asset-b",
				},
			],
		]);

		await act(async () =>
			save.resolve(assetList({ nodes: [node({ chosen: "asset-b" })] }))
		);
		expect(radio("Result 2 second.mp4")).toBeChecked();
		expect(radio("Result 1 first.mp4")).not.toBeChecked();
		expect(radio("Result 1 closing.mp4")).toBeChecked();
		expect(assets).toHaveBeenCalledTimes(2);
	});

	it("keeps the old choice when saving fails and clears the alert on success", async () => {
		const { assets } = await renderList(
			assetList({ nodes: [node({ chosen: "asset-a" })] })
		);
		assets
			.mockRejectedValueOnce(new Error("disk full"))
			.mockResolvedValueOnce(
				assetList({ nodes: [node({ chosen: "asset-a" })] })
			)
			.mockResolvedValueOnce(
				assetList({ nodes: [node({ chosen: "asset-b" })] })
			);

		fireEvent.click(radio("Result 2 second.mp4"));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			en("studioAssets.saveFailed")
		);
		expect(radio("Result 1 first.mp4")).toBeChecked();
		expect(radio("Result 2 second.mp4")).not.toBeChecked();
		await waitFor(() =>
			expect(screen.queryByRole("status")).not.toBeInTheDocument()
		);

		fireEvent.click(radio("Result 2 second.mp4"));
		await waitFor(() => expect(radio("Result 2 second.mp4")).toBeChecked());
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("shows the current state after a choice is refused", async () => {
		const { assets } = await renderList(assetList());
		assets.mockRejectedValueOnce(new Error("removed")).mockResolvedValueOnce(
			assetList({
				nodes: [node({ versions: [FIRST, { ...SECOND, mediaId: null }] })],
			})
		);
		fireEvent.click(radio("Result 2 second.mp4"));
		await waitFor(() => expect(radio("Result 2 second.mp4")).toBeDisabled());
		expect(assets).toHaveBeenLastCalledWith(LIST_REQUEST);
	});

	it("disables a version that is not in the library", async () => {
		const { assets } = await renderList(
			assetList({
				nodes: [node({ versions: [FIRST, { ...SECOND, mediaId: null }] })],
			})
		);
		const missing = radio("Result 2 second.mp4");
		expect(radio("Result 1 first.mp4")).toBeEnabled();
		expect(missing).toBeDisabled();
		expect(missing).toHaveAccessibleDescription(
			new RegExp(en("studioAssets.notImported"))
		);
		fireEvent.click(missing);
		expect(assets).toHaveBeenCalledTimes(1);
	});

	it("reports an unavailable choice without checking another version", async () => {
		await renderList(
			assetList({
				nodes: [
					node({ selection: { state: "unavailable", assetId: "removed" } }),
				],
			})
		);
		expect(
			screen.getByRole("radiogroup", { name: "Opening shot" })
		).toHaveAccessibleDescription(en("studioAssets.unavailable"));
		for (const item of screen.getAllByRole("radio")) {
			expect(item).not.toBeChecked();
		}
	});

	it("selects by keyboard without reaching the editor's key handlers", async () => {
		const { studio, assets } = createStudio();
		assets
			.mockResolvedValueOnce(assetList())
			.mockResolvedValueOnce(
				assetList({ nodes: [node({ chosen: "asset-b" })] })
			);
		const parentKeys: string[] = [];
		const documentKeys: string[] = [];
		const onDocumentKey = (event: KeyboardEvent) => {
			documentKeys.push(event.key);
		};
		document.addEventListener("keydown", onDocumentKey);
		try {
			render(
				<main onKeyDown={(event) => parentKeys.push(event.key)}>
					{panel({ studio })}
				</main>
			);
			await screen.findAllByRole("radio");

			await userEvent.tab();
			expect(radio("Result 1 first.mp4")).toHaveFocus();
			parentKeys.length = 0;
			documentKeys.length = 0;

			await userEvent.keyboard("{ArrowDown}");
			await waitFor(() => expect(radio("Result 2 second.mp4")).toHaveFocus());
			expect(assets).toHaveBeenCalledTimes(1);

			await userEvent.keyboard(" ");
			await waitFor(() => expect(radio("Result 2 second.mp4")).toBeChecked());
			expect(assets).toHaveBeenCalledTimes(2);
			expect(assets).toHaveBeenLastCalledWith(
				expect.objectContaining({ action: "select", assetId: "asset-b" })
			);
			expect(parentKeys).toEqual([]);
			expect(documentKeys).toEqual([]);
		} finally {
			document.removeEventListener("keydown", onDocumentKey);
		}
	});
});

describe("StudioAssets stale responses", () => {
	const EARLIER = assetList({ nodes: [node({ label: "Earlier node" })] });
	const CURRENT = assetList({ nodes: [node({ label: "Current node" })] });

	it.each([
		{ change: "project", next: { projectId: "project-2" } },
		{ change: "canvas", next: { cloudProjectId: OTHER_CANVAS } },
		{ change: "refresh", next: { refreshKey: "sync-2" } },
	])("ignores a late list from an earlier $change", async ({ next }) => {
		const { studio, assets } = createStudio();
		const earlier = deferred<StudioAssetList>();
		const current = deferred<StudioAssetList>();
		assets
			.mockReturnValueOnce(earlier.promise)
			.mockReturnValueOnce(current.promise);
		const { rerender } = render(panel({ studio }));
		rerender(panel({ studio, ...next }));
		expect(assets).toHaveBeenCalledTimes(2);

		await act(async () => earlier.resolve(EARLIER));
		expect(screen.queryByText("Earlier node")).toBeNull();
		expect(screen.getByRole("status")).toBeInTheDocument();

		await act(async () => current.resolve(CURRENT));
		expect(screen.getByText("Current node")).toBeInTheDocument();
		expect(screen.queryByText("Earlier node")).toBeNull();
	});

	it("ignores a late failure from an earlier refresh", async () => {
		const { studio, assets } = createStudio();
		const earlier = deferred<StudioAssetList>();
		assets.mockReturnValueOnce(earlier.promise).mockResolvedValueOnce(CURRENT);
		const { rerender } = render(panel({ studio }));
		rerender(panel({ studio, refreshKey: "sync-2" }));
		await screen.findByText("Current node");

		await act(async () => earlier.reject(new Error("late")));
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getByText("Current node")).toBeInTheDocument();
	});

	it("drops the old list and a late save when the canvas changes", async () => {
		const { studio, assets, view } = await renderList(EARLIER);
		const save = deferred<StudioAssetList>();
		assets.mockReturnValueOnce(save.promise).mockResolvedValueOnce(CURRENT);
		fireEvent.click(radio("Result 2 second.mp4"));

		view.rerender(panel({ studio, cloudProjectId: OTHER_CANVAS }));
		expect(screen.queryByText("Earlier node")).toBeNull();
		await screen.findByText("Current node");

		await act(async () =>
			save.resolve(assetList({ nodes: [node({ chosen: "asset-b" })] }))
		);
		expect(screen.getByText("Current node")).toBeInTheDocument();
		expect(radio("Result 2 second.mp4")).not.toBeChecked();
		expect(assets).toHaveBeenCalledTimes(3);
	});

	it("keeps the list visible while it refreshes and if the refresh fails", async () => {
		const { studio, assets, view } = await renderList(EARLIER);
		const refresh = deferred<StudioAssetList>();
		assets.mockReturnValueOnce(refresh.promise);
		view.rerender(panel({ studio, refreshKey: "sync-2" }));

		expect(screen.getByRole("status")).toBeInTheDocument();
		expect(screen.getByText("Earlier node")).toBeInTheDocument();

		await act(async () => refresh.reject(new Error("offline")));
		expect(screen.getByRole("alert")).toHaveTextContent(
			en("studioAssets.failed")
		);
		expect(screen.getByText("Earlier node")).toBeInTheDocument();
	});

	it("does not let an overlapping refresh undo a saved choice", async () => {
		const { studio, assets, view } = await renderList(
			assetList({ nodes: [node({ chosen: "asset-a" })] })
		);
		const saved = assetList({ nodes: [node({ chosen: "asset-b" })] });
		const save = deferred<StudioAssetList>();
		const refresh = deferred<StudioAssetList>();
		assets
			.mockReturnValueOnce(save.promise)
			.mockReturnValueOnce(refresh.promise)
			.mockResolvedValueOnce(saved);
		fireEvent.click(radio("Result 2 second.mp4"));
		view.rerender(panel({ studio, refreshKey: "sync-2" }));

		await act(async () => save.resolve(saved));
		await act(async () =>
			refresh.resolve(assetList({ nodes: [node({ chosen: "asset-a" })] }))
		);
		expect(radio("Result 2 second.mp4")).toBeChecked();
		expect(radio("Result 1 first.mp4")).not.toBeChecked();
	});
});

describe("StudioAssets in the sync dialog", () => {
	const BOUND: StudioSyncState = {
		projectId: PROJECT,
		cloudProjectId: CANVAS,
		autoSync: true,
		status: "ready",
		title: "Demo canvas",
		syncId: "pass-1",
		lastSync: "2026-01-01T00:00:00.000Z",
	};

	function openDialog() {
		fireEvent.click(
			screen.getByRole("button", { name: en("studioSync.title") })
		);
		return screen.findByRole("dialog");
	}

	it("asks for a canvas instead of listing media while unbound", async () => {
		const { studio, assets } = createStudio();
		render(<StudioSyncButton studio={studio} />);
		const dialog = await openDialog();

		expect(
			await within(dialog).findByRole("textbox", {
				name: en("studioSync.search"),
			})
		).toBeInTheDocument();
		await within(dialog).findByText(en("studioSync.empty"));
		expect(screen.queryByTestId("studio-assets")).toBeNull();
		expect(assets).not.toHaveBeenCalled();
	});

	it("reloads the media once after a sync settles", async () => {
		const { studio, assets, emit } = createStudio({ syncState: BOUND });
		assets.mockResolvedValue(assetList());
		render(<StudioSyncButton studio={studio} />);
		const dialog = await openDialog();

		expect(await within(dialog).findAllByRole("radio")).toHaveLength(2);
		expect(assets.mock.calls).toEqual([[LIST_REQUEST]]);

		emit({ ...BOUND, status: "syncing", syncId: "pass-2" });
		emit({ ...BOUND, status: "syncing", syncId: "pass-2", downloaded: 1 });
		expect(assets).toHaveBeenCalledTimes(1);

		emit({
			...BOUND,
			syncId: "pass-2",
			lastSync: "2026-01-01T00:01:00.000Z",
		});
		await waitFor(() => expect(assets).toHaveBeenCalledTimes(2));
		expect(within(dialog).getAllByRole("radio")).toHaveLength(2);
		await waitFor(() =>
			expect(
				within(dialog).queryByRole("status", {
					name: en("studioAssets.loading"),
				})
			).toBeNull()
		);
		expect(assets).toHaveBeenCalledTimes(2);
	});

	it("toggles auto-sync by keyboard without starting playback", async () => {
		const { studio, assets } = createStudio({ syncState: BOUND });
		assets.mockResolvedValue(assetList());
		const documentKeys: string[] = [];
		const onDocumentKey = (event: KeyboardEvent) => {
			documentKeys.push(event.key);
		};
		// The editor's playback shortcuts listen here.
		document.addEventListener("keydown", onDocumentKey);
		try {
			render(<StudioSyncButton studio={studio} />);
			await openDialog();
			const toggle = await screen.findByTestId("studio-sync-auto");
			const pauses = () =>
				vi
					.mocked(studio.sync)
					.mock.calls.filter(([{ action }]) => action === "pause").length;
			for (const [index, key] of [" ", "{Enter}"].entries()) {
				await waitFor(() => expect(toggle).toBeEnabled());
				act(() => toggle.focus());
				await userEvent.keyboard(key);
				await waitFor(() => expect(pauses()).toBe(index + 1));
			}
			expect(documentKeys).toEqual([]);

			await waitFor(() => expect(toggle).toBeEnabled());
			act(() => toggle.focus());
			await userEvent.tab();
			expect(toggle).not.toHaveFocus();
			expect(screen.getByRole("dialog")).toContainElement(
				document.activeElement as HTMLElement
			);
			act(() => toggle.focus());
			await userEvent.keyboard("{Escape}");
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
			expect(documentKeys).toEqual(["Tab", "Escape"]);
		} finally {
			document.removeEventListener("keydown", onDocumentKey);
		}
	});

	it("still closes with Escape from a version", async () => {
		const { studio, assets } = createStudio({ syncState: BOUND });
		assets.mockResolvedValue(assetList());
		render(<StudioSyncButton studio={studio} />);
		await openDialog();
		const [first] = await screen.findAllByRole("radio");

		fireEvent.keyDown(first, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});
});

describe("studioAssets translations", () => {
	it.each(STUDIO_ASSET_KEYS)("has matching EN and ZH text for %s", (key) => {
		const placeholders = SUPPORTED_LOCALES.map((locale) => {
			const text = TRANSLATIONS[locale][key];
			expect(text.trim()).not.toBe("");
			return text.match(/{{\w+}}/g) ?? [];
		});
		for (const found of placeholders) expect(found).toEqual(placeholders[0]);
		expect(TRANSLATIONS.en[key]).not.toMatch(/[\u3400-\u9fff]/);
		expect(TRANSLATIONS.zh[key]).toMatch(/[\u3400-\u9fff]/);
	});

	it("covers every studioAssets key in the dictionary", () => {
		const defined = Object.keys(TRANSLATIONS.en).filter((key) =>
			key.startsWith("studioAssets.")
		);
		expect(defined.sort()).toEqual([...STUDIO_ASSET_KEYS].sort());
	});

	it("renders the panel in Chinese", async () => {
		useLocaleStore.getState().setLocale({ locale: "zh" });
		await renderList(assetList());
		expect(
			screen.getByRole("region", {
				name: translate({ locale: "zh", key: "studioAssets.title" }),
			})
		).toBeInTheDocument();
		expect(
			screen.getByRole("radio", {
				name: `${translate({
					locale: "zh",
					key: "studioAssets.result",
					values: { index: 1 },
				})} first.mp4`,
			})
		).toBeInTheDocument();
	});
});
