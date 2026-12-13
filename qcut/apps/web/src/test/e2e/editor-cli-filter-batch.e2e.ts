/**
 * The report of 2026-12-13, replayed against a real editor.
 *
 * `editor:element:filter --track-id <main>` put a catalogue filter on a
 * 47-clip main track. Each clip kept its own copy of the filter's 64³ LUT
 * (about 15 MB as JSON); the editor's renderer ran out of memory around the
 * 20th clip, the main process did not notice, `editor health` kept saying
 * `ok`, and every later command timed out.
 *
 * Here: a filter with a 64³ LUT goes onto 47 clips and stays one cube (in
 * the timeline, in storage, in the export); and a renderer that is lost is
 * reported, fails requests at once, and comes back by itself.
 */

import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect } from "@playwright/test";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";

const FFMPEG = path.resolve("electron/resources/ffmpeg/darwin-arm64/ffmpeg");
const CLIPS = 47;
/** 电影柔光 of the local catalogue: the filter of the report. */
const SOFT_GLOW = "7447126702137904420";
/**
 * What `element filter` answers when this machine does not have the filter:
 * it is not in the local catalogue, its package cannot be used here, or the
 * filter runtime is not there (compose-filter-stack-resolver.ts).
 */
const FILTER_NOT_ON_THIS_MACHINE =
	/is not in the local catalog|no supported native|No supported single LUT|could not be decoded|not available in Filter Lab|runtime is not ready/;

type Json = Record<string, unknown>;

interface CliOutcome<T> {
	ok: boolean;
	data: T;
	error?: string;
	ms: number;
	stdoutBytes: number;
}

function cli<T = Json>({
	apiPort,
	args,
}: {
	apiPort: number;
	args: string[];
}): Promise<CliOutcome<T>> {
	const started = Date.now();
	return new Promise((resolve, reject) => {
		execFile(
			"bun",
			["--silent", "run", "qcut", "--", ...args, "--json"],
			{
				cwd: path.resolve("."),
				env: { ...process.env, QCUT_API_PORT: String(apiPort) },
				maxBuffer: 256 * 1024 * 1024,
				timeout: 300_000,
			},
			(_error, stdout, stderr) => {
				const start = stdout.indexOf("{");
				if (start < 0) {
					reject(new Error(`${args[0]} printed no JSON: ${stdout}\n${stderr}`));
					return;
				}
				const envelope = JSON.parse(stdout.slice(start)) as {
					status: string;
					error?: string;
					data?: { data?: T } & Json;
				};
				resolve({
					ok: envelope.status === "ok",
					data: (envelope.data?.data ?? {}) as T,
					error: envelope.error,
					ms: Date.now() - started,
					stdoutBytes: stdout.length,
				});
			}
		);
	});
}

interface ExportedTimeline {
	tracks: Array<{
		id: string;
		isMain?: boolean;
		elements: Array<Json & { id: string }>;
	}>;
	sharedCubes?: Record<string, { size: number; values: number[] }>;
}

/** A 64³ cube with distinct values, as a catalogue filter's LUT is. */
function heavyCube(): { size: number; values: number[] } {
	const size = 64;
	const values: number[] = [];
	for (let index = 0; index < size ** 3 * 3; index += 1) {
		values.push(Math.fround(((index * 31) % 255) / 255));
	}
	return { size, values };
}

function filterStack({ cube }: { cube: unknown }) {
	return {
		enabled: true,
		effects: [
			{
				id: "glow",
				enabled: true,
				resourceId: "e2e-soft-glow",
				version: "e2e",
				intensity: 55,
				implementation: "shader",
				fidelity: "structural",
				color: {
					multiPass: {
						enabled: true,
						presetId: "e2e:soft-glow",
						name: "E2E soft glow",
						intensity: 55,
						fidelity: "structural",
						passes: [
							{ kind: "bloom", threshold: 0.86, radius: 13, amount: 70 },
							{ kind: "lut", cube, intensity: 80 },
						],
					},
				},
			},
		],
	};
}

/** The cube slot of a clip's first effect, as the export gives it. */
function passCube(element: Json): unknown {
	const stack = element.filterStack as ReturnType<typeof filterStack>;
	return stack?.effects?.[0]?.color?.multiPass?.passes?.[1]?.cube;
}

test.use({ captureScreenshotVideo: false, appCredentials: "empty" });
test.setTimeout(600_000);

test("a filter on a 47-clip track is one cube, and a lost renderer comes back", async ({
	apiPort,
	apiToken,
	electronApp,
	page,
}) => {
	test.skip(!existsSync(FFMPEG), "bundled ffmpeg missing");
	await page.waitForLoadState("domcontentloaded");
	const run = <T = Json>(...args: string[]) => cli<T>({ apiPort, args });
	const notes: string[] = [];
	const note = (label: string, value: unknown) => {
		notes.push(
			`${label}: ${typeof value === "string" ? value : JSON.stringify(value)}`
		);
	};
	const mainLog: string[] = [];
	for (const stream of [
		electronApp.process().stdout,
		electronApp.process().stderr,
	]) {
		stream?.on("data", (chunk: Buffer) => mainLog.push(chunk.toString()));
	}
	const api = async (route: string) => {
		const started = Date.now();
		const response = await fetch(`http://127.0.0.1:${apiPort}${route}`, {
			headers: { Authorization: `Bearer ${apiToken}` },
		});
		const body = (await response.json()) as {
			success: boolean;
			error?: string;
			data?: Json;
		};
		return { status: response.status, body, ms: Date.now() - started };
	};
	const rendererHeapMb = () =>
		page.evaluate(() =>
			Math.round(
				((performance as unknown as { memory?: { usedJSHeapSize: number } })
					.memory?.usedJSHeapSize ?? 0) / 1048576
			)
		);

	const workDir = mkdtempSync(path.join(tmpdir(), "qcut-filter-batch-"));
	const video = path.join(workDir, "grey.mp4");
	execFileSync(FFMPEG, [
		"-y",
		"-v",
		"error",
		"-f",
		"lavfi",
		"-i",
		"color=c=0x808080:size=320x180:rate=24:duration=60",
		"-pix_fmt",
		"yuv420p",
		video,
	]);

	const created = await run<{ projectId: string }>(
		"editor:project:create",
		"--name",
		"Filter batch E2E (delete me)",
		"--open"
	);
	expect(created.ok, created.error).toBe(true);
	const projectId = created.data.projectId;
	const pid = ["--project-id", projectId];
	await run(
		"editor:project:update-settings",
		...pid,
		"--data",
		JSON.stringify({ width: 320, height: 180, fps: 24 })
	);
	await run("editor:navigator:open", ...pid, "--wait-ready");

	const manifestPath = path.join(workDir, "timeline.json");
	writeFileSync(
		manifestPath,
		JSON.stringify({
			media: [{ alias: "grey", path: video }],
			tracks: [
				{
					name: "Main",
					type: "media",
					isMain: true,
					elements: Array.from({ length: CLIPS }, (_, index) => ({
						alias: `clip-${index + 1}`,
						type: "media",
						media: "grey",
						startTime: index,
						duration: 60,
						trimStart: index,
						trimEnd: 60 - index - 1,
						name: `clip ${index + 1}`,
					})),
				},
			],
		})
	);
	const applied = await run<{ verified: boolean }>(
		"editor:timeline:apply",
		...pid,
		"--manifest",
		`@${manifestPath}`,
		"--replace"
	);
	expect(applied.ok, applied.error).toBe(true);
	const exportTimeline = async () => {
		const exported = await run<ExportedTimeline>(
			"editor:timeline:export",
			...pid
		);
		expect(exported.ok, exported.error).toBe(true);
		return exported;
	};
	const bare = await exportTimeline();
	const main = bare.data.tracks.find((track) => track.isMain);
	expect(main?.elements).toHaveLength(CLIPS);
	const bareBytes = JSON.stringify(bare.data).length;
	const heapBefore = await rendererHeapMb();
	note("timeline export, 47 clips, no filter (bytes)", bareBytes);

	// --- The filter on every clip: one cube, sent and kept once --------------
	const cube = heavyCube();
	const oneClipBytes = JSON.stringify(filterStack({ cube })).length;
	note("one clip's filter stack with its cube in place (bytes)", oneClipBytes);
	expect(oneClipBytes).toBeGreaterThan(10 * 1024 * 1024);
	const filterManifest = path.join(workDir, "filter.json");
	writeFileSync(
		filterManifest,
		JSON.stringify({
			// A table of the manifest's own naming, as a hand-written one has.
			sharedCubes: { glow: cube },
			tracks: [],
			updates: (main?.elements ?? []).map((element) => ({
				elementId: element.id,
				filterStack: filterStack({ cube: { sharedCubeId: "glow" } }),
			})),
		})
	);
	const filtered = await run<{ verified: boolean }>(
		"editor:timeline:apply",
		...pid,
		"--manifest",
		`@${filterManifest}`
	);
	expect(filtered.ok, filtered.error).toBe(true);
	expect(filtered.data.verified).toBe(true);
	note("filter on 47 clips through timeline apply (ms)", filtered.ms);

	const withFilter = await exportTimeline();
	const filteredClips = (
		withFilter.data.tracks.find((track) => track.isMain)?.elements ?? []
	).filter((element) => element.filterStack);
	expect(filteredClips).toHaveLength(CLIPS);
	const cubeIds = Object.keys(withFilter.data.sharedCubes ?? {});
	expect(cubeIds).toHaveLength(1);
	expect(cubeIds[0]).toMatch(/^cube64-[0-9a-f]{16}$/);
	for (const element of filteredClips) {
		expect(passCube(element)).toEqual({ sharedCubeId: cubeIds[0] });
	}
	expect(withFilter.data.sharedCubes?.[cubeIds[0]].values).toEqual(cube.values);
	const filteredBytes = JSON.stringify(withFilter.data).length;
	note("timeline export, 47 clips with the filter (bytes)", filteredBytes);
	note("timeline export with the filter (ms)", withFilter.ms);
	// One cube and the clips: 47 copies would be about 700 MB.
	expect(filteredBytes).toBeLessThan(bareBytes + oneClipBytes + 512 * 1024);
	const heapAfter = await rendererHeapMb();
	note("renderer JS heap before / after the filter (MB)", [
		heapBefore,
		heapAfter,
	]);
	// It reached 2.1 GB and died when every clip held a cube and every undo
	// step copied them all.
	expect(heapAfter).toBeLessThan(600);

	// --- The catalogue filter of the report, when this machine has it -------
	const catalogued = await run<{ updated: number }>(
		"editor:element:filter",
		...pid,
		"--track-id",
		String(main?.id),
		"--resource-id",
		SOFT_GLOW,
		"--intensity",
		"55"
	);
	note("editor:element:filter with 电影柔光", {
		ok: catalogued.ok,
		ms: catalogued.ms,
		error: catalogued.error,
		updated: catalogued.data.updated,
	});
	if (catalogued.ok) {
		expect(catalogued.data.updated).toBe(CLIPS);
		expect(await rendererHeapMb()).toBeLessThan(600);
	} else {
		// Without the filter on this machine the command says so, and only
		// that is taken for "not here": any other failure (a refused update,
		// a timeout, a crash) is a failure of the request this test is for.
		expect(catalogued.error).toMatch(FILTER_NOT_ON_THIS_MACHINE);
		// Put the E2E filter back for the checks below.
		expect(
			(
				await run(
					"editor:timeline:apply",
					...pid,
					"--manifest",
					`@${filterManifest}`
				)
			).ok
		).toBe(true);
	}
	const beforeCrash = await exportTimeline();
	const cubesBeforeCrash = beforeCrash.data.sharedCubes ?? {};
	expect(Object.keys(cubesBeforeCrash)).toHaveLength(1);

	// --- The renderer is lost ---------------------------------------------
	const healthy = await api("/api/claude/health");
	expect(healthy.body.data).toMatchObject({
		status: "ok",
		window: { hasWindow: true, renderer: { status: "ok", crashCount: 0 } },
	});
	const gone = await electronApp.evaluate(({ BrowserWindow }) => {
		const contents = BrowserWindow.getAllWindows()[0].webContents;
		return new Promise<{ reason: string; exitCode: number }>((resolve) => {
			contents.once("render-process-gone", (_event, details) =>
				resolve({ reason: details.reason, exitCode: details.exitCode })
			);
			contents.forcefullyCrashRenderer();
		});
	});
	note("render-process-gone", gone);
	const [crashedHealth, refused] = await Promise.all([
		api("/api/claude/health"),
		api(`/api/claude/timeline/${projectId}`),
	]);
	note("editor health right after the loss", crashedHealth.body.data?.window);
	note("timeline read right after the loss", {
		status: refused.status,
		ms: refused.ms,
		error: refused.body.error,
	});
	expect(crashedHealth.body.data?.status).toBe("degraded");
	expect(crashedHealth.body.data?.window).toMatchObject({
		hasWindow: true,
		renderer: {
			status: "crashed",
			crashCount: 1,
			lastCrash: { reason: gone.reason, exitCode: gone.exitCode },
		},
	});
	expect(String((crashedHealth.body.data?.window as Json).note)).toContain(
		`The editor window crashed (reason: ${gone.reason}`
	);
	// The request is refused with the reason, not left to time out (5 s).
	expect(refused.body.success).toBe(false);
	expect(refused.body.error).toContain(
		`The editor window crashed (reason: ${gone.reason}, exit code ${gone.exitCode})`
	);
	expect(refused.ms).toBeLessThan(2000);

	// --- ... and comes back by itself --------------------------------------
	await expect
		.poll(
			async () =>
				(
					(await api("/api/claude/health")).body.data?.window as {
						renderer: { status: string; lastCrash?: { recovery: string } };
					}
				).renderer,
			{ timeout: 60_000, message: "the window is reloaded" }
		)
		.toMatchObject({ status: "ok", lastCrash: { recovery: "reloaded" } });
	expect(mainLog.join("")).toContain(
		`[EditorWindow] The editor's renderer process is gone (reason: ${gone.reason}, exit code ${gone.exitCode}). Reloading the window.`
	);
	const reopened = await run<{ readiness: { ready: boolean } }>(
		"editor:navigator:open",
		...pid,
		"--wait-ready"
	);
	expect(reopened.ok, reopened.error).toBe(true);

	// The new renderer starts with an empty cube store: what it exports
	// now was read back from the project's storage.
	const afterCrash = await exportTimeline();
	expect(afterCrash.data.sharedCubes).toEqual(cubesBeforeCrash);
	const clipsAfter =
		afterCrash.data.tracks.find((track) => track.isMain)?.elements ?? [];
	expect(clipsAfter.filter((element) => element.filterStack)).toHaveLength(
		CLIPS
	);
	const cleared = await run<{ updated: number }>(
		"editor:element:filter",
		...pid,
		"--track-id",
		String(main?.id),
		"--clear"
	);
	expect(cleared.ok, cleared.error).toBe(true);
	expect(cleared.data.updated).toBe(CLIPS);
	const afterClear = await exportTimeline();
	expect(afterClear.data.sharedCubes).toBeUndefined();

	console.log(`\n=== filter batch E2E notes ===\n${notes.join("\n")}\n`);
});
