import { expect, type Page } from "@playwright/test";
import type { useTimelineStore } from "../../../stores/timeline-store";
import { createTestProject } from "./electron-helpers";
import { addSampleVideo } from "./sample-video";
import type { PointerActions } from "./pointer-workflow";

async function expectGrayscalePreview({ page }: { page: Page }) {
	const preview = page.getByTestId("color-preview-canvas");
	await expect(preview).toBeVisible();
	await expect
		.poll(
			() =>
				preview.evaluate((canvas: HTMLCanvasElement) => {
					const context = canvas.getContext("2d");
					if (!context || !canvas.dataset.renderedFrameCount) return false;
					// A scanline through the test bars must retain contrast after desaturation.
					const row = context.getImageData(
						0,
						Math.floor(canvas.height / 4),
						canvas.width,
						1
					).data;
					let low = 255;
					let high = 0;
					for (let i = 0; i < row.length; i += 4) {
						const r = row[i];
						const g = row[i + 1];
						const b = row[i + 2];
						if (Math.max(r, g, b) - Math.min(r, g, b) > 2) return false;
						low = Math.min(low, r);
						high = Math.max(high, r);
					}
					return high - low > 100;
				}),
			{ intervals: [16, 32, 50], message: "Expected grayscale test bars" }
		)
		.toBe(true);
}

export async function prepareColor({ page }: { page: Page }) {
	await createTestProject(page, "Pointer color grading");
	const clip = await addSampleVideo({ page });
	const elementId = await clip.getAttribute("data-element-id");
	if (!elementId) throw new Error("Missing sample clip identifier");
	await page.getByTestId("panel-tab-properties").click();
	await page
		.getByTestId("media-properties-primary-tabs")
		.getByRole("tab", { name: /^(调整|Adjust)$/ })
		.click();
	const basic = page.getByTestId("color-module-basic");
	const temperature = basic.getByLabel(/^(色温数值|Temperature value)$/);
	const saturation = basic.getByLabel(/^(饱和度数值|Saturation value)$/);
	const reset = basic.getByRole("button", {
		name: /^(重置调整|Reset Adjust.*)$/,
	});
	await expect(temperature).toHaveValue("0");
	await expect(saturation).toHaveValue("0");
	await temperature.evaluate((node) =>
		node.scrollIntoView({ block: "center" })
	);

	const readGrade = () =>
		page.evaluate(
			({ id }) => {
				const { __timelineStore } = window as unknown as {
					__timelineStore: typeof useTimelineStore;
				};
				const element = __timelineStore
					.getState()
					.tracks.flatMap((track) => track.elements)
					.find((candidate) => candidate.id === id);
				if (element?.type !== "media") throw new Error("Sample clip not found");
				return element.color?.basic;
			},
			{ id: elementId }
		);

	return async ({ click, fill }: PointerActions) => {
		await fill({ locator: temperature, pointerId: "temperature", value: "60" });
		await fill({ locator: saturation, pointerId: "saturation", value: "-100" });
		await expect
			.poll(readGrade)
			.toMatchObject({ enabled: true, temperature: 60, saturation: -100 });
		await expectGrayscalePreview({ page });
		await click({ locator: reset, pointerId: "reset" });
		await expect
			.poll(readGrade)
			.toMatchObject({ temperature: 0, saturation: 0 });
		await expect(page.getByTestId("color-preview-canvas")).toHaveCount(0);
	};
}
