import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TrackedLegs } from "@qcut/editor-core";
import { expect } from "@playwright/test";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";
import {
	runBodyEditorCommand,
	readBodyPortraitAdjustments,
} from "./helpers/body-desktop-editor";
import {
	seek,
	waitForPausedFrame,
} from "./helpers/independent-body-video-helpers";
import {
	armCompositeCapture,
	installCompositeExportCapture,
	type CapturedExportFrame,
} from "./helpers/portrait-composite-capture";
import { createBodyImageEvidence } from "./helpers/body-image-evidence";
import type {
	CompositeEvidenceWindow,
	CompositeSettings,
} from "./helpers/portrait-composite-project";

interface Shot {
	seed?: boolean;
	stabilization?: number;
	source: string;
	track: string;
	start: number;
	count: number;
	/** Absolute timeline frame with a visible leg for independent strength checks. */
	sample: number;
	duration: number;
	trimStart: number;
	trimEnd: number;
}

function sampleFrames({ shots }: { shots: Shot[] }) {
	const samples = new Set<number>();
	for (const { start, count, sample } of shots) {
		const last = start + count - 1;
		if (
			!Number.isInteger(count) ||
			count < 1 ||
			!Number.isInteger(sample) ||
			sample < start ||
			sample > last
		)
			throw new Error(`Invalid sample ${sample} for frames ${start}–${last}`);
		samples.add(Math.min(start + 2, last));
		samples.add(sample);
		samples.add(Math.max(start, last - 1));
	}
	return [...samples].sort((a, b) => a - b);
}

interface PreviewFrame {
	frame: number;
	variant?: "weak" | "slim" | "lengthen";
}

interface ShotElement {
	id: string;
	sourceName: string;
	startTime: number;
}

const fixture = process.env.QCUT_LEG_SHOTS;
test.setTimeout(720000);
test.skip(!fixture, "Local video and timed leg tracks required");
test("tracked leg strengths on trimmed video agree between preview and renderer export", async ({
	page,
	apiPort,
}, testInfo) => {
	const shots = JSON.parse(readFileSync(String(fixture), "utf8")) as Shot[];
	const output = process.env.QCUT_LEG_OUTPUT ?? testInfo.outputPath("legs");
	mkdirSync(output, { recursive: true });
	const run = <T>({ args }: { args: string[] }) =>
		runBodyEditorCommand<T>({ apiPort, args, timeout: 480000 });
	const fps = 30;
	const totalFrames = shots.reduce((sum, s) => sum + s.count, 0);
	const samples = sampleFrames({ shots });
	const settings: CompositeSettings = {
		width: 1080,
		height: 1920,
		fps,
		seconds: totalFrames / fps,
		totalFrames,
		transitionSeconds: 0,
		fit: "contain",
		samples,
	};
	const { projectId } = await run<{ projectId: string }>({
		args: [
			"editor:project:create",
			"--name",
			"Dynamic leg tracking · timeline QA",
			"--width",
			"1080",
			"--height",
			"1920",
			"--fps",
			"30",
			"--open",
			"--wait-ready",
		],
	});
	const pid = ["--project-id", projectId];
	console.log("project ready", projectId);
	await run({
		args: [
			"editor:media:batch-import",
			...pid,
			"--sources",
			[...new Set(shots.map((s) => s.source))].join(","),
		],
	});
	const elements = shots.map((s) => ({
		alias: "shot" + s.start,
		type: "media",
		sourceName: path.basename(s.source),
		startTime: s.start / fps,
		duration: s.duration,
		trimStart: s.trimStart,
		trimEnd: s.trimEnd,
		volume: 0,
		fitMode: "contain",
	}));
	const manifest = path.join(output, "source.json");
	writeFileSync(
		manifest,
		JSON.stringify({
			projectId,
			tracks: [
				{
					isMain: true,
					name: "Tracking",
					type: "media",
					alias: "picture",
					elements,
				},
			],
		})
	);
	await run({
		args: [
			"editor:timeline:apply",
			...pid,
			"--manifest",
			"@" + manifest,
			"--replace",
			"--atomic",
			"--verify",
		],
	});
	const snapshot = async () =>
		run<{
			tracks: { id: string; elements: ShotElement[] }[];
		}>({ args: ["editor:timeline:export", ...pid] });
	const timeline = await snapshot();
	const panel = page.getByTestId("jianying-portrait-adjustments");
	const previewFile = ({ frame, variant }: PreviewFrame) =>
		path.join(output, `${variant ?? "preview"}-${frame}.png`);
	const preview = async ({ frame, variant }: PreviewFrame) => {
		await seek({ page, frame, fps });
		await waitForPausedFrame({ page, frame, timeout: 15000 });
		await expect(
			page.locator(
				`[data-canvas-composition-preview="ready"][data-frame="${frame}"]`
			)
		).toHaveCount(1, { timeout: 15000 });
		const result = await page.evaluate((n) => {
			const image = document.querySelector<HTMLImageElement>(
				'[data-canvas-composition-preview="ready"]'
			);
			if (image && Number(image.dataset.frame) === n && image.naturalWidth) {
				const canvas = document.createElement("canvas");
				canvas.width = image.naturalWidth;
				canvas.height = image.naturalHeight;
				canvas.getContext("2d")?.drawImage(image, 0, 0);
				return { type: "composition", png: canvas.toDataURL() };
			}
			throw new Error("No matching paused frame");
		}, frame);
		writeFileSync(
			previewFile({ frame, variant }),
			Buffer.from(result.png.split(",")[1], "base64")
		);
		console.log(variant ?? "preview", frame, result.type);
	};
	const prepare = async ({ shot }: { shot: Shot }) => {
		const name = path.basename(shot.source);
		const matches = timeline.tracks.flatMap((track) =>
			track.elements
				.filter(
					({ sourceName, startTime }) =>
						sourceName === name && Math.round(startTime * fps) === shot.start
				)
				.map(({ id }) => ({ trackId: track.id, elementId: id }))
		);
		expect(matches, `${name} at frame ${shot.start}`).toHaveLength(1);
		const { trackId, elementId } = matches[0];
		console.log("adjust", shot.start);
		await seek({ page, frame: shot.sample, fps });
		if (shot.stabilization) {
			await page.evaluate(
				({ trackId, elementId, stabilization }) => {
					const timeline = (
						window as unknown as CompositeEvidenceWindow
					).__timelineStore.getState();
					timeline.updateMediaElement(trackId, elementId, {
						enhancements: {
							stabilization,
							denoise: 0,
							clarity: 0,
							upscale: 1,
							relight: 0,
							beauty: 0,
						},
					});
				},
				{ trackId, elementId, stabilization: shot.stabilization }
			);
			await expect(page.getByTestId("stabilized-video-canvas")).toHaveAttribute(
				"data-source-time",
				/[0-9]/,
				{ timeout: 180000 }
			);
		}
		await run({
			args: [
				"editor:timeline:select",
				...pid,
				"--elements",
				JSON.stringify([{ trackId, elementId }]),
			],
		});
		await page
			.getByTestId("media-properties")
			.getByRole("tab", { name: "美颜美体", exact: true })
			.click();
		await panel.getByRole("combobox", { name: "美颜处理引擎" }).click();
		await page.getByRole("option", { name: "自研", exact: true }).click();
		const toggle = panel.getByRole("switch", { name: "启用自研美颜美体" });
		if ((await toggle.getAttribute("aria-checked")) !== "true")
			await toggle.click();
		await panel.getByRole("tab", { name: "美体", exact: true }).click();
		const saved = async () =>
			(await readBodyPortraitAdjustments({ page, elementId }))?.trackedLegs;
		const reference = JSON.parse(
			readFileSync(shot.track, "utf8")
		) as TrackedLegs;
		if (shot.seed) {
			await panel.getByTestId("tracked-legs-mark").click();
			const canvas = page.getByTestId("tracked-legs-frame");
			await expect(canvas).toBeEnabled();
			await canvas.scrollIntoViewIfNeeded();
			const box = await canvas.boundingBox();
			if (!box) throw new Error("No frame for marking");
			const first = reference.frames[0];
			if (!first.left || !first.right)
				throw new Error("Both legs need to be visible in the seed frame");
			const points = [first.left, first.right].flatMap((leg) => [
				leg.hip,
				leg.knee,
				leg.ankle,
			]);
			await points.reduce(
				(p, point) =>
					p.then(() =>
						canvas.click({
							position: { x: point.x * box.width, y: point.y * box.height },
						})
					),
				Promise.resolve()
			);
			await page.screenshot({
				path: path.join(output, "marks-" + shot.start + ".png"),
			});
			await page.getByTestId("tracked-legs-start").click();
			await expect(canvas).toHaveCount(0, { timeout: 60000 });
		} else {
			await panel.getByTestId("tracked-legs-import").setInputFiles(shot.track);
		}
		// Imported tracks can span a longer source than this timeline trim.
		await expect
			.poll(async () => (await saved())?.frames.length)
			.toBe(shot.seed ? shot.count : reference.frames.length);
		const original = await saved();
		if (!original) throw new Error("Missing leg settings");
		if (!shot.seed) expect(original.frames).toEqual(reference.frames);
		const set = async ({
			key,
			value,
		}: {
			key: "slim" | "lengthen";
			value: number;
		}) => {
			const input = panel
				.getByTestId("tracked-legs-" + key)
				.locator('input[type="number"]');
			await input.fill(String(value));
			await input.press("Tab");
			await expect.poll(async () => (await saved())?.[key]).toBe(value);
		};
		if (shot.seed) {
			const thumb = panel.getByTestId("tracked-legs-slim").getByRole("slider");
			await thumb.scrollIntoViewIfNeeded();
			const handle = await thumb.boundingBox();
			if (!handle) throw new Error("Missing leg slider");
			const x = handle.x + handle.width / 2;
			const y = handle.y + handle.height / 2;
			await page.mouse.move(x, y);
			await page.mouse.down();
			await page.mouse.move(x + 36, y, { steps: 7 });
			await page.mouse.up();
			await expect
				.poll(async () => (await saved())?.slim)
				.toBeGreaterThan(original.slim);
		}
		const captureStrength = async ({
			slim,
			lengthen,
			variant,
		}: Pick<TrackedLegs, "slim" | "lengthen"> &
			Pick<PreviewFrame, "variant">) => {
			await set({ key: "slim", value: slim });
			await set({ key: "lengthen", value: lengthen });
			expect(await saved()).toEqual({ ...original, slim, lengthen });
			const frame = shot.sample === 0 ? 1 : shot.sample - 1;
			if (frame < totalFrames) {
				await seek({ page, frame, fps });
				await waitForPausedFrame({ page, frame, timeout: 15000 });
			}
			await preview({ frame: shot.sample, variant });
		};
		// A 0/0 baseline bypasses composition. Hold one slider fixed for each comparison.
		await captureStrength({ variant: "weak", slim: 1, lengthen: 1 });
		await captureStrength({ variant: "slim", slim: 90, lengthen: 1 });
		await captureStrength({ variant: "lengthen", slim: 1, lengthen: 90 });
		await captureStrength({
			slim: reference.slim,
			lengthen: reference.lengthen,
		});
		await page.screenshot({
			path: path.join(output, "panel-" + shot.start + ".png"),
		});
	};
	await shots.reduce(
		(p, shot) => p.then(() => prepare({ shot })),
		Promise.resolve()
	);
	writeFileSync(
		path.join(output, "timeline.json"),
		JSON.stringify(await snapshot())
	);
	await [...samples]
		.reverse()
		.reduce((p, frame) => p.then(() => preview({ frame })), Promise.resolve());
	await page.evaluate(() =>
		(window as unknown as CompositeEvidenceWindow).__playbackStore
			.getState()
			.play()
	);
	try {
		await expect
			.poll(
				() =>
					page.evaluate(
						(shotsTime) => {
							const state = (
								window as unknown as CompositeEvidenceWindow
							).__playbackStore.getState();
							const live = document.querySelector<HTMLCanvasElement>(
								'[data-testid="color-preview-canvas"]'
							);
							const data = live?.dataset;
							return (
								state.isPlaying &&
								data?.renderedPortraitStatus === "applied" &&
								Number(data.renderedSourceTimestampSeconds) > shotsTime &&
								data.renderedLegTime === data.renderedSourceTimestampSeconds
							);
						},
						shots[0].trimStart + 4 / fps
					),
				{ intervals: [60, 110, 150], timeout: 5000 }
			)
			.toBe(true);
		await page.screenshot({ path: path.join(output, "playing.png") });
	} finally {
		await seek({ page, frame: samples[0], fps });
	}
	const frames: CapturedExportFrame[] = [];
	await installCompositeExportCapture({
		page,
		output,
		frames,
		settings,
		allowedPasses: ["combined"],
	});
	await armCompositeCapture({ page, pass: "combined", settings });
	const job = await run<{ engine?: string }>({
		args: [
			"editor:export:start",
			...pid,
			"--preset",
			"tiktok",
			"--fps",
			"30",
			"--format",
			"mp4",
			"--output",
			path.join(output, "timeline.mp4"),
			"--poll",
		],
	});
	writeFileSync(
		path.join(output, "export.json"),
		JSON.stringify({ job, frames })
	);
	expect(job.engine).toBe("renderer-muxer");
	expect(frames.map((f) => f.frameIndex).sort((a, b) => a - b)).toEqual(
		samples
	);
	const { rgba, difference } = createBodyImageEvidence({
		ffmpeg: path.resolve("electron/resources/ffmpeg/darwin-arm64/ffmpeg"),
		width: 1080,
		height: 1920,
	});
	const stats = frames.map((f) => ({
		frame: f.frameIndex,
		...difference({
			left: rgba({ file: previewFile({ frame: f.frameIndex }) }),
			right: rgba({ file: path.join(output, f.file) }),
		}),
	}));
	writeFileSync(
		path.join(output, "metrics.json"),
		JSON.stringify(stats, null, 2)
	);
	for (const { sample: frame } of shots) {
		const left = rgba({ file: previewFile({ frame, variant: "weak" }) });
		for (const variant of ["slim", "lengthen"] as const) {
			const right = rgba({ file: previewFile({ frame, variant }) });
			const { changedPixels } = difference({ left, right });
			expect(changedPixels, `${variant} at frame ${frame}`).toBeGreaterThan(
				100
			);
		}
	}
	for (const stat of stats) expect(stat.maxRgb).toBeLessThanOrEqual(1);
});
