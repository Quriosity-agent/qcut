import { execFileSync } from "node:child_process";
import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, type ElectronApplication, type Page } from "@playwright/test";
import type { useExportStore } from "../../../stores/export-store";
import { exportFfmpeg, probeVideoFrames } from "./desktop-export-evidence";
import { stubExportSaveDialog } from "./e2e-export-helpers";

const expectedFrames = 150;
function verifyStream({ file }: { file: string }) {
	const stream = probeVideoFrames({ file });
	expect(stream, file).toMatchObject({
		width: 854,
		height: 480,
		nb_read_frames: String(expectedFrames),
		avg_frame_rate: "30/1",
	});
	expect(Number(stream.duration), file).toBeCloseTo(5, 3);
	return stream;
}

function frameScores({
	nativePath,
	muxerPath,
}: {
	nativePath: string;
	muxerPath: string;
}) {
	const rows = execFileSync(
		exportFfmpeg,
		[
			"-v",
			"error",
			"-xerror",
			"-i",
			nativePath,
			"-i",
			muxerPath,
			"-filter_complex",
			"[0:v]settb=1/30,setpts=PTS-STARTPTS[native];" +
				"[1:v]settb=1/30,setpts=PTS-STARTPTS[muxer];" +
				"[native][muxer]ssim=stats_file=-:shortest=1",
			"-an",
			"-f",
			"null",
			"-",
		],
		{ encoding: "utf8", timeout: 30_000 }
	);
	const scores = rows
		.trim()
		.split(/\r?\n/)
		.map((row, index) => {
			const match = /^n:(\d+) .*? All:([0-9.]+)/.exec(row);
			if (!match || Number(match[1]) !== index + 1)
				throw new Error("Unexpected SSIM frame: " + row);
			return Number(match[2]);
		});
	expect(scores).toHaveLength(expectedFrames);
	return scores;
}

async function exportGrade({
	outputDir,
	page,
	electronApp,
	engine,
}: {
	outputDir: string;
	page: Page;
	electronApp: ElectronApplication;
	engine: "native" | "muxer";
}) {
	const name = "qcut-color-" + engine + "-proof";
	const outputPath = path.resolve(outputDir, name + ".mp4");
	await stubExportSaveDialog({ electronApp, outputPath });
	await page.getByTestId("export-button").click();
	const dialog = page.getByTestId("export-dialog");
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: /^File Name/ }).click();
	await dialog.getByTestId("export-filename-input").fill(name);
	await dialog.getByTestId("export-quality-select").getByRole("button").click();
	await dialog.locator('[role="radio"][value="480p"]').click();
	await dialog.getByRole("button", { name: /Export Engine/ }).click();
	const selection = engine === "muxer" ? "standard" : "cli";
	await dialog.locator(`[role="radio"][value="${selection}"]`).click();
	await expect(dialog.getByText("5.00s", { exact: true })).toBeVisible();
	const audio = dialog.getByRole("checkbox", {
		name: "Include audio in export",
	});
	if (await audio.count()) await audio.uncheck();
	await dialog.getByTestId("export-start-button").click();
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const { error, exportHistory } = (
						window as unknown as { __exportStore: typeof useExportStore }
					).__exportStore.getState();
					return { error, result: exportHistory[0] };
				}),
			{ timeout: 120000, intervals: [500, 1000] }
		)
		.toMatchObject({
			error: null,
			result: { success: true, filename: path.basename(outputPath) },
		});
	expect((await stat(outputPath)).size).toBeGreaterThan(1000);
	await dialog
		.getByRole("button", { name: "Close export dialog", exact: true })
		.click();
	return outputPath;
}

export async function expectColorExportParity({
	page,
	electronApp,
	outputDir,
}: {
	page: Page;
	electronApp: ElectronApplication;
	outputDir: string;
}) {
	const activeEngines: string[] = [];
	// Recommendations run before the user selects an engine. Only creation identifies the actual path.
	page.on("console", (message) => {
		const match = /EXPORT ENGINE CREATION: Creating (\w+) engine instance/.exec(
			message.text()
		);
		if (match) activeEngines.push(match[1]);
	});
	const nativePath = await exportGrade({
		page,
		electronApp,
		outputDir,
		engine: "native",
	});
	expect(activeEngines).toEqual(["cli"]);
	const muxerPath = await exportGrade({
		page,
		electronApp,
		outputDir,
		engine: "muxer",
	});
	expect(activeEngines).toEqual(["cli", "muxer"]);
	const native = verifyStream({ file: nativePath });
	const muxer = verifyStream({ file: muxerPath });
	const scores = frameScores({ nativePath, muxerPath });
	const mean = ({ count }: { count: number }) =>
		scores.slice(0, count).reduce((sum, value) => sum + value, 0) / count;
	const opening = mean({ count: 27 });
	const full = mean({ count: expectedFrames });
	await writeFile(
		path.join(outputDir, "color-parity.json"),
		JSON.stringify(
			{ activeEngines, native, muxer, opening, full, scores },
			null,
			2
		)
	);
	expect(opening, "First 0.9s SSIM").toBeGreaterThan(0.9);
	expect(full, "Full 5s SSIM").toBeGreaterThanOrEqual(0.9);
}
