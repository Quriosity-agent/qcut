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

async function syncDesktopTransitions() {
	if (window.electronAPI?.platform !== "darwin") return;
	const listIds = window.electronAPI.jianyingTransitions?.listIndependentIds;
	const presets = await import(
		"../../../electron/native-pipeline/transitions/independent-presets"
	);
	presets.syncRendererMediaPresets({ nativeIds: [] });
	if (!listIds) return;
	const initial = presets.INDEPENDENT_TRANSITIONS;

	const verify = async () => {
		try {
			const nativeIds = await listIds("verify-standard");
			// A late startup response must not replace a newer full Lab inspection.
			if (
				presets.INDEPENDENT_TRANSITIONS === initial &&
				Array.isArray(nativeIds)
			) {
				presets.syncRendererMediaPresets({ nativeIds });
			}
		} catch {
			// The portable catalog stays usable if the host is unavailable.
		}
	};

	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const deadline = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, 1000);
		});
		await Promise.race([verify(), deadline]);
	} finally {
		clearTimeout(timer);
	}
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
