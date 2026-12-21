import { expect, type Page, test } from "@playwright/test";
import type { useMediaStore } from "../../../stores/media-store";
import type { useTimelineStore } from "../../../stores/timeline-store";
import { generateSoundEffect } from "./audio-export-benchmark";
import { createTestProject, ensureMediaTabActive } from "./electron-helpers";
import { type PointerActions, inOrder, pointerPoint } from "./pointer-workflow";

interface AudioWindow extends Window {
	__mediaStore: typeof useMediaStore;
	__timelineStore: typeof useTimelineStore;
}

const layers = [
	{ pointerId: "Low", toneHz: 220, control: "muted" },
	{ pointerId: "Mid", toneHz: 440, control: "solo" },
	{ pointerId: "High", toneHz: 660, control: "muted" },
] as const;

async function prepareLayers({ page }: { page: Page }) {
	const seconds = 5;
	const sources = await Promise.all(
		layers.map(async ({ pointerId, toneHz, control }) => {
			const name = `${pointerId}-${toneHz}Hz.wav`;
			const filePath = test.info().outputPath(name);
			await generateSoundEffect({ filePath, toneHz, seconds });
			return { pointerId, name, filePath, control };
		})
	);

	await ensureMediaTabActive(page);
	await page
		.locator('input[type="file"][accept*="audio/"]')
		.setInputFiles(sources.map(({ filePath }) => filePath));
	await expect(page.getByTestId("media-item")).toHaveCount(sources.length);

	return page.evaluate(
		({ sources, seconds }) => {
			const { __mediaStore, __timelineStore } =
				window as unknown as AudioWindow;
			const { mediaItems } = __mediaStore.getState();
			const timeline = __timelineStore.getState();
			const tracks = sources.map(({ name, pointerId, control }, index) => {
				const media = mediaItems.find((item) => item.name === name);
				if (!media) throw new Error(`Missing audio source ${name}`);
				const trackId = timeline.addTrack("audio");
				timeline.renameTrack(trackId, pointerId);
				const clipId = timeline.addElementToTrack(
					trackId,
					{
						type: "media",
						name,
						mediaId: media.id,
						startTime: index * 0.5,
						duration: seconds,
						trimStart: 0,
						trimEnd: 0,
					},
					{ selectElement: false }
				);
				if (!clipId) throw new Error(`Could not insert ${name}`);
				return { trackId, clipId, pointerId, control };
			});
			timeline.setTrackHeightMode("compact");
			return tracks;
		},
		{ sources, seconds }
	);
}

async function prepareAudioPlan({ page }: { page: Page }) {
	await createTestProject(page, "Three-track mix");
	const tracks = await prepareLayers({ page });
	const mix = await page.evaluateHandle(() => {
		const store = (window as unknown as AudioWindow).__timelineStore;
		const read = () =>
			store.getState().tracks.map(({ id, elements, muted, audio }) => ({
				trackId: id,
				clips: elements.map(({ id }) => id),
				muted: muted === true,
				solo: audio?.solo === true,
			}));
		return { store, read };
	});
	const initial = await mix.evaluate(({ read }) => read());
	const [low, mid, high] = tracks.map(
		({ trackId, clipId, pointerId, control }) => {
			expect(initial).toContainEqual({
				trackId,
				clips: [clipId],
				muted: false,
				solo: false,
			});
			const locator = page
				.locator(
					`[data-testid="timeline-track-label"][data-track-id="${trackId}"]`
				)
				.getByRole("button", {
					name: control === "muted" ? /mute|静音/i : /solo|独奏/i,
				});
			return { trackId, pointerId, control, locator };
		}
	);

	// Center the three controls before capturing coordinates for the entire sequence.
	await mid.locator.evaluate((button) =>
		button.scrollIntoView({
			block: "center",
			inline: "nearest",
			behavior: "instant",
		})
	);

	const active = structuredClone(initial);
	const steps = [low, high, mid, low, high, mid].map(
		({ trackId, locator, pointerId, control }) => {
			const track = active.find((row) => row.trackId === trackId);
			if (!track) throw new Error(`Missing track ${trackId}`);
			track[control] = !track[control];
			return { locator, pointerId, expected: structuredClone(active) };
		}
	);
	return { steps, mix, initial };
}

export async function prepareAudio({ page }: { page: Page }) {
	const { steps, mix } = await prepareAudioPlan({ page });
	return ({ click }: PointerActions) =>
		inOrder({
			items: steps,
			run: async ({ locator, pointerId, expected }) => {
				await click({ locator, pointerId });
				await expect
					.poll(() => mix.evaluate(({ read }) => read()))
					.toEqual(expected);
			},
		});
}

export async function prepareAudioClicks({ page }: { page: Page }) {
	const { steps, mix, initial } = await prepareAudioPlan({ page });
	const actions = await Promise.all(
		steps.map(async ({ locator, pointerId }) => {
			await expect(locator).toBeInViewport({ ratio: 1 });
			return {
				action: "click",
				pointerId,
				...(await pointerPoint({ locator })),
				holdMs: 0,
				durationMs: 0,
			};
		})
	);
	const expected = [initial, ...steps.map(({ expected }) => expected)];
	return { actions, mix, expected };
}
