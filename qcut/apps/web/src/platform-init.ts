/**
 * Platform environment detection and adapter initialization.
 *
 * Must be called before any platform API usage.
 * Detects whether running in Electron or browser and loads
 * the appropriate adapter.
 *
 * @module platform-init
 */

import { initPlatform } from "@qcut/platform-core";

/** Detect if we're running inside Electron. */
function detectElectron(): boolean {
	return typeof window !== "undefined" && !!window.electronAPI?.isElectron;
}

async function loadTransitionIds({
	listIds,
}: {
	listIds: () => Promise<string[]>;
}) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const timeout = new Promise<string[]>((resolve) => {
			timer = setTimeout(() => resolve([]), 1000);
		});
		const ids = await Promise.race([listIds(), timeout]);
		return Array.isArray(ids) ? ids : [];
	} catch {
		return [];
	} finally {
		clearTimeout(timer);
	}
}

async function syncDesktopTransitions() {
	if (window.electronAPI?.platform !== "darwin") return;
	const listIds = window.electronAPI.jianyingTransitions?.listIndependentIds;
	const [{ syncRendererMediaPresets }, nativeIds] = await Promise.all([
		import("../../../electron/native-pipeline/transitions/independent-presets"),
		listIds ? loadTransitionIds({ listIds }) : [],
	]);
	syncRendererMediaPresets({ nativeIds });
}

/**
 * Initialize the platform adapter based on runtime environment.
 * Call once at app startup before rendering.
 */
export async function setupPlatform(): Promise<void> {
	if (detectElectron()) {
		const [{ createDesktopAdapter }] = await Promise.all([
			import("@qcut/platform-desktop"),
			syncDesktopTransitions(),
		]);
		initPlatform(createDesktopAdapter());
	} else {
		const { createWebAdapter } = await import("@qcut/platform-web");
		initPlatform(createWebAdapter());
	}
}
