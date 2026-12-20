import { expect, type Page } from "@playwright/test";
import {
	importedCaptionElements,
	parseSubtitleFile,
} from "../../../lib/captions/caption-import";
import type { usePlaybackStore } from "../../../stores/editor/playback-store";
import type { useTimelineStore } from "../../../stores/timeline/timeline-store";
import { createTestProject } from "./electron-helpers";
import { addSampleVideo } from "./sample-video";
import type { PointerActions } from "./pointer-workflow";

interface CaptionWindow {
	__timelineStore: typeof useTimelineStore;
	__playbackStore: typeof usePlaybackStore;
}

const subtitle = `1
00:00:00,000 --> 00:00:02,000
Morning light

2
00:00:02,000 --> 00:00:05,000
Across the city`;

export async function prepareCaption({ page }: { page: Page }) {
	await createTestProject(page, "Pointer subtitles");
	await addSampleVideo({ page });
	const cues = importedCaptionElements({
		segments: parseSubtitleFile({ content: subtitle }),
		language: "en",
	});
	const trackId = await page.evaluate(
		({ cues }) => {
			const editor = window as unknown as CaptionWindow;
			const timeline = editor.__timelineStore.getState();
			const trackId = timeline.findOrCreateTrack("captions");
			const ids = cues.map((cue) => timeline.addElementToTrack(trackId, cue));
			const [elementId, neighborId] = ids;
			if (!elementId || !neighborId)
				throw new Error("Cannot add subtitle cues");
			timeline.applyCaptionStyle({
				trackId,
				elementId,
				scope: "element",
				style: { bold: false, fontSize: 72, outlineWidth: 4 },
			});
			timeline.selectElement(trackId, elementId);
			editor.__playbackStore.getState().seek(1);
			const tracks = editor.__timelineStore.getState().tracks;
			const captionIndex = tracks.findIndex((track) => track.id === trackId);
			const videoIndex = tracks.findIndex(
				(track) => track.type === "media" && track.elements.length > 0
			);
			if (captionIndex < 0 || captionIndex >= videoIndex)
				throw new Error("Captions must be above the sample video");
			return trackId;
		},
		{ cues }
	);

	const readCues = () =>
		page.evaluate(
			({ trackId }) => {
				const editor = window as unknown as CaptionWindow;
				return editor.__timelineStore
					.getState()
					.tracks.find((track) => track.id === trackId)
					?.elements.filter((element) => element.type === "captions");
			},
			{ trackId }
		);
	await page.getByTestId("panel-tab-properties").click();
	await page.getByTestId("caption-text-tab-trigger").click();
	const panel = page.getByTestId("caption-text-tab");
	const locator = panel.locator("textarea");
	const preview = page.getByTestId("caption-layout").locator(":scope > div");
	const bold = panel.getByRole("button", { name: /^(Bold|粗体)$/ });
	const initial = await readCues();
	if (!initial || initial.length !== 2 || !initial[0].style) {
		throw new Error("Expected a styled cue and a neighboring subtitle");
	}
	const original = initial[0].text;
	const value = "Golden hour · 夕阳";
	const changed = {
		...initial[0],
		text: value,
		style: { ...initial[0].style, bold: true },
	};
	await expect(locator).toHaveValue(original);
	await expect(preview).toBeVisible();
	await expect(preview).toBeInViewport();
	await expect(preview).toHaveText(original);
	await expect(preview).toHaveCSS("font-weight", "400");

	return async ({ click, fill }: PointerActions) => {
		await fill({ locator, pointerId: "Subtitle", value });
		await click({ locator: bold, pointerId: "Style" });
		await expect(preview).toHaveText(value);
		await expect(preview).toHaveCSS("font-weight", "700");
		expect(await readCues()).toEqual([changed, initial[1]]);

		await click({ locator: bold, pointerId: "Style" });
		await fill({ locator, pointerId: "Subtitle", value: original });
		await expect(preview).toHaveText(original);
		await expect(preview).toHaveCSS("font-weight", "400");
		expect(await readCues()).toEqual(initial);
	};
}
