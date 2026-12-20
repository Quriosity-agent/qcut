/**
 * Electron E2E Testing Helpers
 *
 * Core fixtures and app-level helpers for Playwright E2E tests.
 * Panel/media helpers: e2e-panel-helpers.ts
 * Export/recording helpers: e2e-export-helpers.ts
 */

import { randomBytes } from "node:crypto";
import { test as base, Page } from "@playwright/test";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { ElectronApplication, _electron as electron } from "playwright";
import { join as pathJoin, resolve as pathResolve } from "path";
import ffmpegStaticPath from "ffmpeg-static";
import { startElectronScreencast } from "./electron-screencast";
import type { AppLocale } from "../../../lib/i18n/translations";

const SCREENSHOT_VIDEO_FPS = 2;
const SCREENSHOT_CAPTURE_INTERVAL_MS = 500;

function waitForDuration({
	durationMs,
}: {
	durationMs: number;
}): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, durationMs);
	});
}

async function buildVideoFromScreenshotFrames({
	frameDirectoryPath,
	outputVideoPath,
	fps,
}: {
	frameDirectoryPath: string;
	outputVideoPath: string;
	fps: number;
}): Promise<boolean> {
	try {
		if (!ffmpegStaticPath) {
			console.warn(
				"⚠️  ffmpeg-static path unavailable; skipping screenshot video encoding"
			);
			return false;
		}
		const ffmpegPath: string = ffmpegStaticPath;

		const inputPatternPath = pathResolve(frameDirectoryPath, "frame-%06d.png");
		const ffmpegArgs = [
			"-y",
			"-hide_banner",
			"-loglevel",
			"error",
			"-framerate",
			String(fps),
			"-i",
			inputPatternPath,
			"-vf",
			"pad=ceil(iw/2)*2:ceil(ih/2)*2",
			"-c:v",
			"libx264",
			"-pix_fmt",
			"yuv420p",
			"-movflags",
			"+faststart",
			outputVideoPath,
		];

		const stderrLines: Array<string> = [];

		await new Promise<void>((resolve, reject) => {
			const ffmpegProcess = spawn(ffmpegPath, ffmpegArgs, {
				stdio: ["ignore", "ignore", "pipe"],
			});

			ffmpegProcess.stderr.on("data", (chunk: Buffer) => {
				stderrLines.push(chunk.toString());
			});

			ffmpegProcess.on("error", (error) => {
				reject(error);
			});

			ffmpegProcess.on("close", (exitCode) => {
				if (exitCode === 0) {
					resolve();
					return;
				}

				reject(
					new Error(
						`ffmpeg exited with code ${exitCode ?? -1}: ${stderrLines.join("").trim()}`
					)
				);
			});
		});

		return true;
	} catch (error) {
		console.warn(
			`⚠️  Failed to encode screenshot frames into video: ${
				error instanceof Error ? error.message : String(error)
			}`
		);
		return false;
	}
}

/**
 * The app under test's own profile, editor API port and state directory for
 * one test. They are exported to `process.env` while the test runs (see
 * `ISOLATION_ENV_NAMES`), because the app, the helpers and CLI runs all read
 * them from there.
 */
export interface AppIsolation {
	userDataDirectory: string;
	apiPort: number;
	stateHome: string;
}

const ISOLATION_ENV_NAMES = [
	"QCUT_API_PORT",
	"XDG_STATE_HOME",
	"QCUT_E2E_USER_DATA_DIR",
	"QCUT_CREDENTIALS_HOME",
] as const;

/** The user's credential files, relative to their home folder. */
const CREDENTIAL_FILES = [
	[".qcut", ".env"],
	[".config", "video-ai-studio", "credentials.env"],
] as const;

/**
 * A home for the app's credential files holding copies of the user's: keys a
 * spec saves (e.g. `apiKeys.set({ falApiKey: "test-…-e2e" })`) land in the
 * copy, never in the files the user's own QCut reads.
 */
async function copyCredentialHome({
	copy,
}: {
	copy: boolean;
}): Promise<string> {
	const home = await mkdtemp(pathJoin(tmpdir(), "qcut-e2e-credentials-"));
	if (!copy) return home;
	for (const segments of CREDENTIAL_FILES) {
		const target = pathJoin(home, ...segments);
		await mkdir(pathJoin(target, ".."), { recursive: true });
		await copyFile(pathJoin(homedir(), ...segments), target).catch(() => {
			// A user without that file gets none in the copy either.
		});
	}
	return home;
}

/**
 * Electron-specific test fixtures that extend Playwright's base fixtures.
 */
export interface ElectronFixtures {
	/** The Electron application instance */
	electronApp: ElectronApplication;
	/** The main window page instance */
	page: Page;
	/**
	 * Encode a low-frame-rate video of the test from Playwright screenshots
	 * taken every 500 ms. Off by default because of its cost; turn it on for a
	 * run with QCUT_E2E_SCREEN_VIDEO=1 or per spec with `test.use`.
	 * Use QCUT_E2E_SCREEN_VIDEO=cdp to retain fast movements and real timing.
	 */
	captureScreenshotVideo: boolean;
	/**
	 * UI language the test runs in. QCut defaults to Chinese, so specs that
	 * look for English copy opt in with `test.use({ appLocale: "en" })`.
	 */
	appLocale: AppLocale;
	/**
	 * Set up for every test: a fresh profile, a free API port and a temporary
	 * state directory, so tests never share state with each other or touch a
	 * QCut the user has open on the default port.
	 */
	appIsolation: AppIsolation;
	/**
	 * The app's credential files: copies of the user's (`copy`, the default,
	 * so specs that call providers keep working) or none at all (`empty`,
	 * for specs that must never reach a provider with the user's account).
	 */
	appCredentials: "copy" | "empty";
}

export async function findAvailablePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => resolve());
	});
	const address = server.address();
	if (!address || typeof address === "string") {
		throw new Error("Could not allocate an API port");
	}
	await new Promise<void>((resolve, reject) => {
		server.close((error) => (error ? reject(error) : resolve()));
	});
	return address.port;
}

export function restoreEnv({
	name,
	value,
}: {
	name: string;
	value: string | undefined;
}): void {
	if (value === undefined) {
		delete process.env[name];
	} else {
		process.env[name] = value;
	}
}

/**
 * Cleans up all persistent storage (IndexedDB, localStorage, sessionStorage)
 * to ensure test isolation and prevent state pollution between tests.
 */
export async function cleanupDatabase(page: Page) {
	try {
		if (page.isClosed()) {
			console.log("🧹 Page already closed, skipping cleanup");
			return;
		}

		console.log("🧹 Starting database cleanup...");

		const cleanupStats = await page.evaluate(async () => {
			const stats = {
				databasesFound: 0,
				databasesDeleted: 0,
				localStorageItems: 0,
				sessionStorageItems: 0,
				cachesCleared: 0,
				databaseNames: [] as string[],
			};

			const databases = await indexedDB.databases();
			stats.databasesFound = databases.length;
			stats.databaseNames = databases
				.map((db) => db.name || "unnamed")
				.filter((name) => name !== "unnamed");

			console.log(
				`📊 Found ${databases.length} IndexedDB database(s) to delete`
			);

			await Promise.all(
				databases.map((db) => {
					if (db.name) {
						console.log(`  🗑️  Deleting database: ${db.name}`);
						return new Promise<void>((resolve, reject) => {
							const request = indexedDB.deleteDatabase(db.name!);
							request.onsuccess = () => {
								stats.databasesDeleted++;
								console.log(`  ✅ Deleted database: ${db.name}`);
								resolve();
							};
							request.onerror = () => {
								console.error(`  ❌ Failed to delete database: ${db.name}`);
								reject(request.error);
							};
							request.onblocked = () => {
								console.warn(
									`  ⚠️  Database ${db.name} deletion blocked, continuing anyway`
								);
								stats.databasesDeleted++;
								resolve();
							};
						});
					}
					return Promise.resolve();
				})
			);

			stats.localStorageItems = localStorage.length;
			if (stats.localStorageItems > 0) {
				console.log(
					`📦 Clearing ${stats.localStorageItems} localStorage item(s)`
				);
				localStorage.clear();
			}

			stats.sessionStorageItems = sessionStorage.length;
			if (stats.sessionStorageItems > 0) {
				console.log(
					`📦 Clearing ${stats.sessionStorageItems} sessionStorage item(s)`
				);
				sessionStorage.clear();
			}

			if ("caches" in window) {
				const cacheNames = await caches.keys();
				stats.cachesCleared = cacheNames.length;
				if (stats.cachesCleared > 0) {
					console.log(
						`🗄️  Clearing ${stats.cachesCleared} service worker cache(s)`
					);
					await Promise.all(
						cacheNames.map((name) => {
							console.log(`  🗑️  Deleting cache: ${name}`);
							return caches.delete(name);
						})
					);
				}
			}

			return stats;
		});

		try {
			await page.evaluate(async () => {
				if (window.electronAPI?.storage?.clear) {
					console.log(
						"📂 Clearing Electron file system storage (project .json files)..."
					);
					await window.electronAPI.storage.clear();
					console.log("✅ Electron file system storage cleared");
				}
			});
		} catch (error) {
			console.warn("⚠️  Failed to clear Electron file system storage:", error);
		}

		console.log("✅ Database cleanup completed:");
		console.log(
			`   📊 Databases deleted: ${cleanupStats.databasesDeleted}/${cleanupStats.databasesFound}`
		);
		console.log(
			`   📦 localStorage items cleared: ${cleanupStats.localStorageItems}`
		);
		console.log(
			`   📦 sessionStorage items cleared: ${cleanupStats.sessionStorageItems}`
		);
		console.log(`   🗄️  Caches cleared: ${cleanupStats.cachesCleared}`);

		if (
			cleanupStats.databasesDeleted > 0 ||
			cleanupStats.localStorageItems > 0 ||
			cleanupStats.sessionStorageItems > 0
		) {
			console.log(
				"🎉 Successfully cleaned up test data - tests will start with clean slate!"
			);

			if (cleanupStats.databaseNames && cleanupStats.databaseNames.length > 0) {
				console.log("\n📝 Database samples (first 10):");
				cleanupStats.databaseNames.slice(0, 10).forEach((name, i) => {
					console.log(`   ${i + 1}. ${name}`);
				});
				if (cleanupStats.databaseNames.length > 10) {
					console.log(
						`   ... and ${cleanupStats.databaseNames.length - 10} more`
					);
				}
			}
		} else {
			console.log("✨ Database already clean - no data to remove");
		}
	} catch (error) {
		console.warn("⚠️  Database cleanup encountered an error:", error);
	}
}

export const test = base.extend<ElectronFixtures>({
	captureScreenshotVideo: [
		process.env.QCUT_E2E_SCREEN_VIDEO === "1" ||
			process.env.QCUT_E2E_SCREEN_VIDEO === "cdp",
		{ option: true },
	],
	appLocale: ["zh", { option: true }],
	appCredentials: ["copy", { option: true }],
	appIsolation: [
		async ({ appCredentials }, use) => {
			const userDataDirectory = await mkdtemp(
				pathJoin(tmpdir(), "qcut-e2e-profile-")
			);
			const stateHome = await mkdtemp(pathJoin(tmpdir(), "qcut-e2e-state-"));
			const credentialHome = await copyCredentialHome({
				copy: appCredentials === "copy",
			});
			const apiPort = await findAvailablePort();
			const previous = ISOLATION_ENV_NAMES.map((name) => ({
				name,
				value: process.env[name],
			}));
			process.env.QCUT_API_PORT = String(apiPort);
			process.env.XDG_STATE_HOME = stateHome;
			process.env.QCUT_E2E_USER_DATA_DIR = userDataDirectory;
			process.env.QCUT_CREDENTIALS_HOME = credentialHome;
			try {
				await use({ userDataDirectory, apiPort, stateHome });
			} finally {
				for (const entry of previous) restoreEnv(entry);
				for (const directory of [
					userDataDirectory,
					stateHome,
					credentialHome,
				]) {
					await rm(directory, { recursive: true, force: true, maxRetries: 3 });
				}
			}
		},
		{ auto: true },
	],
	electronApp: async ({ appIsolation }, use) => {
		const electronApp = await startElectronApp({
			userDataDirectory: appIsolation.userDataDirectory,
		});
		await use(electronApp);
		await electronApp.close();
	},

	page: async (
		{ appLocale, captureScreenshotVideo, electronApp },
		use,
		testInfo
	) => {
		const page = await electronApp.firstWindow();
		let frameCaptureLoopPromise: Promise<void> | null = null;
		let frameCaptureActive = false;
		let frameDirectoryPath: string | null = null;
		let frameCount = 0;

		page.on("console", (msg) => {
			const type = msg.type();
			const text = msg.text();
			const prefix = `[RENDERER ${type.toUpperCase()}]`;

			if (type === "error") {
				console.error(`${prefix} ${text}`);
			} else if (type === "warning") {
				console.warn(`${prefix} ${text}`);
			} else {
				console.log(`${prefix} ${text}`);
			}
		});

		page.on("pageerror", (error) => {
			console.error(`[RENDERER PAGE ERROR] ${error.message}`);
			console.error(error.stack);
		});

		page.on("requestfailed", (request) => {
			console.error(
				`[RENDERER REQUEST FAILED] ${request.url()} - ${request.failure()?.errorText}`
			);
		});

		await page.waitForLoadState("domcontentloaded");

		try {
			await page.waitForFunction(
				() => {
					const root = document.getElementById("root");
					return root && root.children.length > 0;
				},
				{ timeout: 30_000 }
			);
			console.log("✅ React app mounted successfully");
		} catch (error) {
			console.error("❌ React app failed to mount within 30s");
			const html = await page.content();
			console.log("Page HTML length:", html.length);
			const bodyContent = await page.evaluate(
				() => document.body?.innerHTML?.substring(0, 500) || "No body"
			);
			console.log("Body content preview:", bodyContent);
		}

		await cleanupDatabase(page);

		await page.evaluate((locale) => {
			localStorage.setItem("hasSeenOnboarding", "true");
			(
				window as unknown as {
					__localeStore: {
						getState: () => {
							setLocale: (args: { locale: string }) => void;
						};
					};
				}
			).__localeStore
				.getState()
				.setLocale({ locale });
		}, appLocale);

		await navigateToProjects(page);

		if (captureScreenshotVideo && process.env.QCUT_E2E_SCREEN_VIDEO === "cdp") {
			try {
				const finish = await startElectronScreencast({
					page,
					outputPath: testInfo.outputPath("screen-recording.mp4"),
				});
				try {
					await use(page);
				} finally {
					await finish();
				}
			} finally {
				await cleanupDatabase(page);
			}
			return;
		}
		if (captureScreenshotVideo) {
			try {
				frameDirectoryPath = testInfo.outputPath("screen-recording-frames");
				await mkdir(frameDirectoryPath, { recursive: true });
				frameCaptureActive = true;

				frameCaptureLoopPromise = (async () => {
					while (frameCaptureActive) {
						try {
							if (page.isClosed()) {
								break;
							}

							const frameFileName = `frame-${String(frameCount).padStart(6, "0")}.png`;
							const framePath = pathResolve(frameDirectoryPath!, frameFileName);
							await page.screenshot({
								path: framePath,
								animations: "disabled",
							});
							frameCount += 1;
						} catch (error) {
							if (!page.isClosed()) {
								console.warn(
									`⚠️  Screenshot frame capture failed: ${
										error instanceof Error ? error.message : String(error)
									}`
								);
							}
						}

						await waitForDuration({
							durationMs: SCREENSHOT_CAPTURE_INTERVAL_MS,
						});
					}
				})();
			} catch (error) {
				console.warn(
					`⚠️  Failed to initialize per-test screenshot capture: ${
						error instanceof Error ? error.message : String(error)
					}`
				);
			}
		}

		try {
			await use(page);
		} finally {
			frameCaptureActive = false;

			if (frameCaptureLoopPromise) {
				try {
					await frameCaptureLoopPromise;
				} catch (error) {
					console.warn(
						`⚠️  Failed while waiting for screenshot capture loop: ${
							error instanceof Error ? error.message : String(error)
						}`
					);
				}
			}

			if (frameDirectoryPath && frameCount > 0) {
				await buildVideoFromScreenshotFrames({
					frameDirectoryPath,
					outputVideoPath: testInfo.outputPath("screen-recording.mp4"),
					fps: SCREENSHOT_VIDEO_FPS,
				});
			}

			if (frameDirectoryPath) {
				try {
					await rm(frameDirectoryPath, { recursive: true, force: true });
				} catch (error) {
					console.warn(
						`⚠️  Failed to remove temporary screenshot frames: ${
							error instanceof Error ? error.message : String(error)
						}`
					);
				}
			}

			await cleanupDatabase(page);
		}
	},
});

export { expect } from "@playwright/test";

/**
 * Navigates from home page to projects page for E2E testing.
 */
export async function navigateToProjects(page: Page) {
	try {
		await page.waitForLoadState("networkidle", { timeout: 10_000 });

		const anyProjectButton = page.locator(
			'[data-testid="new-project-button"], [data-testid="new-project-button-mobile"], [data-testid="new-project-button-empty-state"]'
		);
		if (await anyProjectButton.first().isVisible({ timeout: 2000 })) {
			return;
		}

		const tryBetaButton = page.locator('a[href="/projects"] button', {
			hasText: "Try early beta",
		});
		if (await tryBetaButton.isVisible({ timeout: 5000 })) {
			await tryBetaButton.click();
		} else {
			await page.evaluate(() => {
				const router = (window as any).router;
				if (router && router.navigate) {
					router.navigate({ to: "/projects" });
				} else {
					window.location.hash = "#/projects";
				}
			});
		}

		await page.waitForSelector(
			'[data-testid="new-project-button"], [data-testid="new-project-button-mobile"], [data-testid="new-project-button-empty-state"], [data-testid="project-list"]',
			{ timeout: 10_000, state: "attached" }
		);
	} catch (error) {
		console.warn(
			"Navigation to projects page failed, continuing anyway:",
			error
		);
	}
}

/**
 * Waits for a project to fully load in the editor interface.
 */
export async function waitForProjectLoad(page: Page) {
	try {
		await Promise.race([
			page.waitForSelector('[data-testid="editor-loaded"]', {
				timeout: 10_000,
			}),
			page.waitForSelector('[data-testid="timeline-track"][data-track-type]', {
				timeout: 10_000,
			}),
			Promise.all([
				page.waitForSelector('[data-testid="timeline-track"]', {
					timeout: 10_000,
				}),
				page.waitForSelector(
					'[data-testid="media-panel"], [data-testid="import-media-button"]',
					{ timeout: 10_000 }
				),
			]),
		]);
	} catch (error) {
		await page.waitForSelector('[data-testid="timeline-track"]', {
			timeout: 15_000,
		});
	}
}

/**
 * Creates a new test project with the specified name.
 */
export async function createTestProject(
	page: Page,
	projectName = "E2E Test Project"
) {
	// Generous waits: on a loaded machine the projects page can take well over
	// 5 s to render, and a short timeout here fails every spec that uses it.
	await page.waitForSelector(
		'[data-testid="new-project-button"], [data-testid="new-project-button-mobile"], [data-testid="new-project-button-empty-state"]',
		{ state: "attached", timeout: 30_000 }
	);

	await page.waitForLoadState("domcontentloaded", { timeout: 30_000 });

	const emptyStateButton = page.getByTestId("new-project-button-empty-state");
	const hasEmptyState = (await emptyStateButton.count()) > 0;

	if (hasEmptyState && (await emptyStateButton.isVisible())) {
		await emptyStateButton.click();
	} else {
		const visibleButton = page
			.locator(
				'[data-testid="new-project-button"]:visible, [data-testid="new-project-button-mobile"]:visible'
			)
			.first();

		if ((await visibleButton.count()) > 0) {
			await visibleButton.click();
		} else {
			const anyButton = page.locator('[data-testid*="new-project"]').first();
			await anyButton.click();
		}
	}

	const nameInput = page.getByTestId("project-name-input");
	if (await nameInput.isVisible({ timeout: 2000 })) {
		await nameInput.fill(projectName);
		await page.getByTestId("create-project-confirm").click();

		await page.waitForSelector('[data-testid="timeline-track"]', {
			timeout: 10_000,
		});
	} else {
		await page.waitForSelector(
			'[data-testid="timeline-track"], [data-testid="editor-container"]',
			{ timeout: 10_000 }
		);
	}

	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");

	await page.waitForTimeout(500);

	try {
		await page.waitForFunction(
			() => {
				const backdrops = document.querySelectorAll(
					'[data-state="open"][aria-hidden="true"]'
				);
				console.log(`Found ${backdrops.length} open modal backdrops`);
				return backdrops.length === 0;
			},
			{ timeout: 3000 }
		);
	} catch (error) {
		console.warn("Modal backdrops still present after Escape key");
		try {
			await page.evaluate(() => {
				const backdrops = document.querySelectorAll(
					'[data-state="open"][aria-hidden="true"]'
				);
				backdrops.forEach((backdrop) => {
					backdrop.remove();
				});
			});
		} catch (e) {
			console.warn("Could not force remove backdrops");
		}
	}

	await waitForProjectLoad(page);
}

/**
 * Starts an Electron application instance for testing.
 */
export async function startElectronApp({
	userDataDirectory,
	colorProfile,
}: {
	userDataDirectory?: string;
	colorProfile?: "srgb";
} = {}) {
	// The editor HTTP API always requires a bearer token. Fix one in this
	// worker's environment so helpers that read QCUT_API_TOKEN match the app.
	process.env.QCUT_API_TOKEN =
		process.env.QCUT_API_TOKEN?.trim() || randomBytes(16).toString("hex");
	// Inside a test, relaunches default to that test's own profile; the API
	// port and state directory come from the test's isolation via process.env.
	const profileDirectory =
		userDataDirectory ?? process.env.QCUT_E2E_USER_DATA_DIR;
	return await electron.launch({
		args: [
			"dist/electron/main.js",
			...(profileDirectory ? [`--user-data-dir=${profileDirectory}`] : []),
			...(colorProfile ? [`--force-color-profile=${colorProfile}`] : []),
		],
		env: {
			...process.env,
			NODE_ENV: "test",
			ELECTRON_DISABLE_GPU: "1",
		},
	});
}

/**
 * Gets the main window from an Electron application instance.
 */
export async function getMainWindow(electronApp: ElectronApplication) {
	const page = await electronApp.firstWindow();
	await page.waitForLoadState("domcontentloaded");
	await waitForAppReady(page);
	return page;
}

/**
 * Waits for the application to be fully ready for testing.
 */
export async function waitForAppReady(page: Page) {
	try {
		await Promise.race([
			page.waitForSelector('[data-testid="app-ready"]', { timeout: 10_000 }),
			page.waitForSelector(
				'[data-testid="new-project-button"], [data-testid="project-list"]',
				{ timeout: 10_000 }
			),
			page.waitForSelector(".app-container, #root", { timeout: 10_000 }),
		]);
	} catch (error) {
		await page.waitForLoadState("networkidle", { timeout: 15_000 });

		await page.waitForFunction(
			() => {
				return (
					document.body &&
					(document.querySelector("[data-testid]") ||
						document.querySelector("#root") ||
						document.querySelector(".app-container"))
				);
			},
			{ timeout: 5000 }
		);
	}
}

// Re-export helpers from sub-modules so existing imports continue to work
export {
	ensureMediaTabActive,
	ensurePanelTabActive,
	ensureTextTabActive,
	ensureStickersTabActive,
	uploadTestMedia,
	importTestVideo,
	importTestAudio,
	importTestImage,
	addStickerToCanvas,
} from "./e2e-panel-helpers.js";

export {
	startScreenRecordingForE2E,
	stopScreenRecordingForE2E,
	getScreenRecordingPermission,
	startExport,
	stubExportSaveDialog,
	waitForExportProgress,
} from "./e2e-export-helpers.js";
