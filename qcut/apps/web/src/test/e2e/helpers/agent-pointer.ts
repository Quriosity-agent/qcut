import { expect } from "@playwright/test";
import { runQCutPipelineCli } from "./qcut-pipeline-cli";

interface TimelineSummary {
	tracks: number;
	elements: number;
	mediaElements: number;
	selectedElements: number;
}

/** The CLI wraps editor responses as data.{schema_version, command, data}. */
export function editorData<T>(
	envelope: { data?: unknown } | undefined
): T | undefined {
	return (envelope?.data as { data?: T } | undefined)?.data;
}

export async function runPointer({
	apiPort,
	args,
}: {
	apiPort: number;
	args: string[];
}) {
	const evidence = await runQCutPipelineCli({ apiPort, args });
	const envelope = evidence.envelopes.find(
		(candidate) => candidate.status === "ok"
	);
	expect(envelope?.status, JSON.stringify(evidence.envelopes)).toBe("ok");
	return envelope;
}

export async function clipBox({
	page,
	index,
}: {
	page: PageHandle;
	index: number;
}) {
	const clip = page.locator('[data-testid="timeline-element"]').nth(index);
	await expect(clip).toBeVisible({ timeout: 10_000 });
	const box = await clip.boundingBox();
	if (!box) throw new Error(`timeline element ${index} has no bounding box`);
	return {
		box,
		center: {
			x: Math.round(box.x + box.width / 2),
			y: Math.round(box.y + box.height / 2),
		},
	};
}

type PageHandle = import("@playwright/test").Page;

async function visibleBox({
	page,
	testId,
}: {
	page: PageHandle;
	testId: string;
}) {
	const locator = page.getByTestId(testId).first();
	await expect(locator).toBeVisible({ timeout: 10_000 });
	const box = await locator.boundingBox();
	if (!box) throw new Error(`${testId} has no bounding box`);
	const viewport = await page.evaluate(() => ({
		width: window.innerWidth,
		height: window.innerHeight,
	}));
	return { box, viewport };
}

export async function centerOf({
	page,
	testId,
}: {
	page: PageHandle;
	testId: string;
}): Promise<{ x: number; y: number }> {
	const { box } = await visibleBox({ page, testId });
	return {
		x: Math.round(box.x + box.width / 2),
		y: Math.round(box.y + box.height / 2),
	};
}

/**
 * A timeline track is as wide as the whole virtual timeline, so its geometric
 * center sits far outside the window. Drop a little way into the visible part
 * of the track instead.
 */
export async function dropPointOnTrack({
	page,
}: {
	page: PageHandle;
}): Promise<{ x: number; y: number }> {
	const { box, viewport } = await visibleBox({
		page,
		testId: "timeline-track",
	});
	const visibleLeft = Math.max(box.x, 0);
	const visibleRight = Math.min(box.x + box.width, viewport.width);
	if (visibleRight <= visibleLeft) {
		throw new Error("timeline-track is not visible inside the viewport");
	}
	return {
		x: Math.round(Math.min(visibleLeft + 160, visibleRight - 20)),
		y: Math.round(box.y + box.height / 2),
	};
}

export function readTimeline(page: PageHandle) {
	return page.evaluate((): TimelineSummary => {
		const store = (
			window as unknown as {
				__timelineStore: {
					getState: () => {
						tracks: Array<{
							elements: Array<{ type?: string; mediaId?: string }>;
						}>;
						selectedElements?: unknown[];
					};
				};
			}
		).__timelineStore.getState();
		const elements = store.tracks.flatMap((track) => track.elements);
		return {
			tracks: store.tracks.length,
			elements: elements.length,
			mediaElements: elements.filter((element) => element.type === "media")
				.length,
			selectedElements:
				(store as unknown as { selectedElements?: unknown[] }).selectedElements
					?.length ?? 0,
		};
	});
}
