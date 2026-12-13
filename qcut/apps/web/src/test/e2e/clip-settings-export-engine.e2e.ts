import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { exportFfmpeg } from "./helpers/desktop-export-evidence";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";

/**
 * What a main-track clip shows, in the file the CLI export writes:
 *
 * - a fade made with opacity keyframes is in the native export, at the
 *   levels the renderer engine gives it (it used to be left out);
 * - a crop and a flip, set through the CLI, are drawn by both engines in
 *   the same place (the native engine used to write the whole picture);
 * - a setting the native engine has no way to draw (an in animation, here)
 *   makes the export a renderer export, and an option only the native engine
 *   takes is refused by name instead of writing the file without it.
 *
 * It leaves no project folder in ~/Documents/QCut/Projects.
 */

/** The bundled FFmpeg of the machine the test runs on. */
const FFMPEG = exportFfmpeg;
/** Agreement of the two engines on a flat picture, in 8-bit levels. */
const ENGINE_TOLERANCE = 8;

function cli<T>({
	apiPort,
	args,
	timeout = 300_000,
}: {
	apiPort: number;
	args: string[];
	timeout?: number;
}): Promise<T> {
	return new Promise((resolve, reject) => {
		execFile(
			"bun",
			["--silent", "run", "qcut", "--", ...args, "--json", "--flat"],
			{
				cwd: path.resolve("."),
				env: { ...process.env, QCUT_API_PORT: String(apiPort) },
				maxBuffer: 8 * 1024 * 1024,
				timeout,
			},
			(error, stdout, stderr) => {
				if (error) {
					reject(new Error(`${args[0]} failed: ${stdout}\n${stderr}`));
					return;
				}
				const last = stdout.trimEnd().lastIndexOf("\n{");
				resolve(JSON.parse(stdout.slice(last + 1)) as T);
			}
		);
	});
}

type Quarter = "top-left" | "top-right" | "bottom-left" | "bottom-right";

/**
 * Mean luma at `time`, in 8-bit levels of the decoded picture: of the whole
 * frame, or of one quarter of it.
 */
function frameLuma({
	file,
	time,
	quarter,
}: {
	file: string;
	time: number;
	quarter?: Quarter;
}): number {
	const corner = quarter
		? `crop=iw/2:ih/2:${quarter.endsWith("right") ? "iw/2" : "0"}:${quarter.startsWith("bottom") ? "ih/2" : "0"},`
		: "";
	const result = spawnSync(
		FFMPEG,
		[
			"-v",
			"error",
			"-ss",
			String(time),
			"-i",
			file,
			"-frames:v",
			"1",
			"-vf",
			`${corner}scale=1:1:flags=area`,
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgb24",
			"-",
		],
		{ maxBuffer: 1024 * 1024 }
	);
	if (result.status !== 0) {
		throw new Error(`ffmpeg sample failed: ${result.stderr?.toString()}`);
	}
	const [r, g, b] = result.stdout;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

interface Exported {
	tracks: Array<{
		id: string;
		elements: Array<{
			id: string;
			type: string;
			rendererOnlyVisuals?: string[];
			crop?: Record<string, number>;
			flipHorizontal?: boolean;
		}>;
	}>;
}

interface ExportJob {
	status: string;
	engine?: string;
}

const WHITE = "color=c=white:s=640x360:r=30:d=3,format=yuv420p";
/** White on its left half, black on its right. */
const HALVES =
	"color=c=black:s=640x360:r=30:d=3,drawbox=x=0:y=0:w=320:h=360:color=white:t=fill,format=yuv420p";

/** A project with three seconds of `picture` (a lavfi source) on its main track. */
async function projectWithClip({
	apiPort,
	workDir,
	picture = WHITE,
	onCreated,
}: {
	apiPort: number;
	workDir: string;
	picture?: string;
	/** Told the project's id as soon as it exists, for the clean-up. */
	onCreated: (projectId: string) => void;
}): Promise<{ projectId: string; trackId: string; elementId: string }> {
	const source = path.join(workDir, "clip.mp4");
	const made = spawnSync(FFMPEG, [
		"-y",
		"-v",
		"error",
		"-f",
		"lavfi",
		"-i",
		picture,
		"-c:v",
		"libx264",
		"-preset",
		"ultrafast",
		source,
	]);
	if (made.status !== 0) throw new Error(made.stderr?.toString());
	const { projectId } = await cli<{ projectId: string }>({
		apiPort,
		args: ["editor:project:create", "--name", "Clip settings", "--open"],
	});
	onCreated(projectId);
	const { tracks } = await cli<{
		tracks: Array<{ id: string; isMain?: boolean }>;
	}>({ apiPort, args: ["editor:track:list", "--project-id", projectId] });
	const trackId = tracks.find((track) => track.isMain)?.id as string;
	await cli({
		apiPort,
		args: [
			"editor:media:batch-import",
			"--project-id",
			projectId,
			"--sources",
			source,
			"--append-to-track",
			trackId,
		],
	});
	const clip = (await exportedClip({ apiPort, projectId })).clip;
	return { projectId, trackId, elementId: clip.id };
}

async function exportedClip({
	apiPort,
	projectId,
}: {
	apiPort: number;
	projectId: string;
}) {
	const timeline = await cli<Exported>({
		apiPort,
		args: ["editor:timeline:export", "--project-id", projectId],
	});
	const clip = timeline.tracks
		.flatMap((track) => track.elements)
		.find((element) => element.type === "media");
	if (!clip) throw new Error("clip not placed");
	return { clip };
}

const PROJECTS_DIR = path.join(homedir(), "Documents", "QCut", "Projects");

/** Removes a folder; a failure is reported, not thrown over the test's own error. */
function removeQuietly(folder: string): void {
	try {
		if (existsSync(folder)) rmSync(folder, { recursive: true, force: true });
	} catch (error) {
		console.warn(`${folder} was not removed: ${error}`);
	}
}

/**
 * Removes the project and its folder. It leaves the editor first, so no
 * empty Untitled Project is left behind. Nothing it meets is thrown: the
 * page may be gone when a test has failed, and that test keeps its own
 * error.
 */
async function deleteProject({
	apiPort,
	page,
	projectId,
}: {
	apiPort: number;
	page: Page;
	projectId: string | undefined;
}): Promise<void> {
	if (!projectId) return;
	try {
		await page.evaluate(() => {
			window.location.hash = "#/projects";
		});
		await page.waitForTimeout(1000);
		await cli({
			apiPort,
			args: ["editor:project:delete", "--project-id", projectId, "--force"],
		});
	} catch (error) {
		console.warn(`project ${projectId} was not deleted: ${error}`);
	} finally {
		removeQuietly(path.join(PROJECTS_DIR, projectId));
	}
}

function exportArgs({
	projectId,
	outputPath,
	extra = [],
}: {
	projectId: string;
	outputPath: string;
	extra?: string[];
}): string[] {
	return [
		"editor:export:start",
		"--project-id",
		projectId,
		"--preset",
		"discord",
		"--format",
		"mp4",
		"--output",
		outputPath,
		...extra,
		"--poll",
	];
}

test.use({ captureScreenshotVideo: false });
test.setTimeout(600_000);

test("the native export fades a main-track clip's opacity keyframes as the renderer does", async ({
	apiPort,
	page,
}) => {
	test.skip(!existsSync(FFMPEG), "bundled ffmpeg missing");
	await page.waitForLoadState("domcontentloaded");
	const workDir = mkdtempSync(path.join(tmpdir(), "qcut-clip-fade-"));
	let createdProjectId: string | undefined;
	try {
		const { projectId, trackId, elementId } = await projectWithClip({
			apiPort,
			workDir,
			onCreated: (id) => {
				createdProjectId = id;
			},
		});
		// Full level for a second, down to a fifth over the next, held after.
		await page.evaluate(
			({ trackId, elementId }) => {
				const store = (
					window as unknown as {
						__timelineStore: {
							getState: () => {
								updateMediaElement: (
									trackId: string,
									elementId: string,
									updates: Record<string, unknown>,
									pushHistory?: boolean
								) => void;
							};
						};
					}
				).__timelineStore.getState();
				store.updateMediaElement(trackId, elementId, {
					keyframes: {
						opacity: [
							{ id: "from", frame: 30, value: 1, easing: "linear" },
							{ id: "to", frame: 60, value: 0.2, easing: "linear" },
						],
					},
				});
			},
			{ trackId, elementId }
		);
		// Nothing here that only the renderer draws.
		expect(
			(await exportedClip({ apiPort, projectId })).clip.rendererOnlyVisuals
		).toBeUndefined();

		const files: Record<string, string> = {};
		for (const engine of ["native", "muxer"] as const) {
			files[engine] = path.join(workDir, `${engine}.mp4`);
			const job = await cli<ExportJob>({
				apiPort,
				timeout: 420_000,
				args: exportArgs({
					projectId,
					outputPath: files[engine],
					extra: ["--engine", engine],
				}),
			});
			expect(job.status, `${engine} export`).toBe("completed");
			expect(job.engine === "renderer-muxer", `${engine} engine`).toBe(
				engine === "muxer"
			);
		}
		// Before the fade, half-way down it, and after it.
		for (const [time, level] of [
			[0.5, 1],
			[1.5, 0.6],
			[2.5, 0.2],
		]) {
			const native = frameLuma({ file: files.native, time });
			const muxer = frameLuma({ file: files.muxer, time });
			console.log(
				`fade at ${time}s: native ${native.toFixed(1)}, renderer ${muxer.toFixed(1)}, keyframes ${(255 * level).toFixed(1)}`
			);
			expect(Math.abs(native - 255 * level), `native at ${time}s`).toBeLessThan(
				ENGINE_TOLERANCE
			);
			expect(Math.abs(native - muxer), `engines at ${time}s`).toBeLessThan(
				ENGINE_TOLERANCE
			);
		}
	} finally {
		try {
			await deleteProject({ apiPort, page, projectId: createdProjectId });
		} finally {
			removeQuietly(workDir);
		}
	}
});

test("both engines draw a clip's crop and flip, set through the CLI, in the same place", async ({
	apiPort,
	page,
}) => {
	test.skip(!existsSync(FFMPEG), "bundled ffmpeg missing");
	await page.waitForLoadState("domcontentloaded");
	const workDir = mkdtempSync(path.join(tmpdir(), "qcut-clip-crop-"));
	let createdProjectId: string | undefined;
	try {
		const { projectId, elementId } = await projectWithClip({
			apiPort,
			workDir,
			picture: HALVES,
			onCreated: (id) => {
				createdProjectId = id;
			},
		});
		// The top half is cut away, then the picture is mirrored: its white
		// half ends on the right, and only the bottom of it is left.
		await cli({
			apiPort,
			args: [
				"editor:element:patch",
				"--project-id",
				projectId,
				"--element-id",
				elementId,
				"--set",
				JSON.stringify({ crop: { top: 0.5 }, flipHorizontal: true }),
			],
		});
		const { clip } = await exportedClip({ apiPort, projectId });
		expect(clip.crop).toEqual({ top: 0.5, right: 0, bottom: 0, left: 0 });
		expect(clip.flipHorizontal).toBe(true);
		expect(clip.rendererOnlyVisuals).toBeUndefined();

		const files: Record<string, string> = {};
		for (const engine of ["native", "muxer"] as const) {
			files[engine] = path.join(workDir, `${engine}.mp4`);
			const job = await cli<ExportJob>({
				apiPort,
				timeout: 420_000,
				args: exportArgs({
					projectId,
					outputPath: files[engine],
					extra: ["--engine", engine],
				}),
			});
			expect(job.status, `${engine} export`).toBe("completed");
			expect(job.engine === "renderer-muxer", `${engine} engine`).toBe(
				engine === "muxer"
			);
		}
		for (const [quarter, level] of [
			["bottom-right", 255],
			["bottom-left", 0],
			["top-right", 0],
			["top-left", 0],
		] as Array<[Quarter, number]>) {
			const native = frameLuma({ file: files.native, time: 1.5, quarter });
			const muxer = frameLuma({ file: files.muxer, time: 1.5, quarter });
			console.log(
				`crop and flip, ${quarter}: native ${native.toFixed(1)}, renderer ${muxer.toFixed(1)}, expected ${level}`
			);
			expect(Math.abs(native - level), `native ${quarter}`).toBeLessThan(
				ENGINE_TOLERANCE
			);
			expect(Math.abs(muxer - level), `renderer ${quarter}`).toBeLessThan(
				ENGINE_TOLERANCE
			);
		}
		// What only the native engine takes still works with them: a range.
		const rangePath = path.join(workDir, "range.mp4");
		const range = await cli<ExportJob>({
			apiPort,
			timeout: 420_000,
			args: exportArgs({
				projectId,
				outputPath: rangePath,
				extra: ["--start-time", "1", "--end-time", "2"],
			}),
		});
		expect(range.status).toBe("completed");
		expect(range.engine).not.toBe("renderer-muxer");
		expect(
			Math.abs(
				frameLuma({ file: rangePath, time: 0.5, quarter: "bottom-right" }) - 255
			)
		).toBeLessThan(ENGINE_TOLERANCE);
	} finally {
		try {
			await deleteProject({ apiPort, page, projectId: createdProjectId });
		} finally {
			removeQuietly(workDir);
		}
	}
});

test("a clip with a setting only the renderer draws is exported by it, which says why", async ({
	apiPort,
	page,
}) => {
	test.skip(!existsSync(FFMPEG), "bundled ffmpeg missing");
	await page.waitForLoadState("domcontentloaded");
	const workDir = mkdtempSync(path.join(tmpdir(), "qcut-clip-animation-"));
	let createdProjectId: string | undefined;
	try {
		const { projectId, trackId, elementId } = await projectWithClip({
			apiPort,
			workDir,
			onCreated: (id) => {
				createdProjectId = id;
			},
		});
		// A fade in over the first second, set in the editor's panel: the API
		// has no field for a clip's animations.
		await page.evaluate(
			({ trackId, elementId }) => {
				const store = (
					window as unknown as {
						__timelineStore: {
							getState: () => {
								updateMediaElement: (
									trackId: string,
									elementId: string,
									updates: Record<string, unknown>,
									pushHistory?: boolean
								) => void;
							};
						};
					}
				).__timelineStore.getState();
				store.updateMediaElement(trackId, elementId, {
					animationInType: "fade",
					animationInDuration: 1,
				});
			},
			{ trackId, elementId }
		);
		expect(
			(await exportedClip({ apiPort, projectId })).clip.rendererOnlyVisuals
		).toEqual(["in animation"]);

		// No engine is asked for: the timeline chooses.
		const outputPath = path.join(workDir, "animated.mp4");
		const job = await cli<ExportJob>({
			apiPort,
			timeout: 420_000,
			args: exportArgs({ projectId, outputPath }),
		});
		expect(job.status).toBe("completed");
		expect(job.engine).toBe("renderer-muxer");
		// Part of the way into the fade the picture is dimmer than after it;
		// the native engine wrote it at full level from the first frame.
		const during = frameLuma({ file: outputPath, time: 0.3 });
		const after = frameLuma({ file: outputPath, time: 2 });
		console.log(
			`in animation: ${during.toFixed(1)} during the fade, ${after.toFixed(1)} after it`
		);
		expect(after).toBeGreaterThan(255 - ENGINE_TOLERANCE);
		expect(during).toBeLessThan(after - 40);

		// What only the native engine takes is refused, and the refusal names
		// the setting, where the range used to be written without the fade.
		await expect(
			cli({
				apiPort,
				args: exportArgs({
					projectId,
					outputPath: path.join(workDir, "range.mp4"),
					extra: ["--start-time", "0", "--end-time", "1"],
				}),
			})
		).rejects.toThrow(
			/clip settings the native export does not draw \(in animation\)/
		);
	} finally {
		try {
			await deleteProject({ apiPort, page, projectId: createdProjectId });
		} finally {
			removeQuietly(workDir);
		}
	}
});
