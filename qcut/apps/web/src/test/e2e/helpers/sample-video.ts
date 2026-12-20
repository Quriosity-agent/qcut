import { expect, type Locator, type Page } from "@playwright/test";
import { importTestVideo } from "./e2e-panel-helpers";

export async function addSampleVideo({
	page,
}: {
	page: Page;
}): Promise<Locator> {
	await importTestVideo(page);
	const item = page
		.getByTestId("media-item")
		.filter({ hasText: /sample-video/i });
	await item.hover();
	await item.locator("button").first().click();
	const clip = page
		.locator('[data-testid="timeline-track"][data-track-type="media"]')
		.getByTestId("timeline-element");
	await expect(clip).toHaveCount(1);
	await clip.click();
	return clip;
}
