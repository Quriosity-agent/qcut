/**
 * Shared resolver for a media element's ordered Filter Lab stack.
 *
 * Both the preview renderer and the canvas export engine turn the stack
 * into extra `BrowserColorGradeLayer`s appended AFTER the element's own
 * color grade, so effect order is render order and the two renderers stay
 * in parity by construction. `safe-passthrough` and disabled effects
 * contribute no layer.
 *
 * An effect's 3D LUT is a reference to the project's shared cube store;
 * the layers carry the cube itself, the same object for every clip.
 */

import type { MediaFilterStack } from "@/types/timeline";
import type { BrowserColorGradeLayer } from "./browser-color-rendering";
import { DEFAULT_MEDIA_COLOR_SETTINGS } from "./color-properties";
import { resolveFilterEffectColor } from "./shared-cube-store";

export function hasEnabledFilterStack({
	filterStack,
}: {
	filterStack: MediaFilterStack | undefined;
}): boolean {
	if (!filterStack?.enabled) return false;
	return filterStack.effects.some(
		(effect) =>
			effect.enabled &&
			(Boolean(effect.color.lut?.enabled && effect.color.lut.cube) ||
				Boolean(effect.color.multiPass?.enabled))
	);
}

/** One grade layer per enabled effect that carries a renderable payload. */
export function mediaFilterStackLayers({
	filterStack,
}: {
	filterStack: MediaFilterStack | undefined;
}): BrowserColorGradeLayer[] {
	if (!filterStack?.enabled) return [];
	const layers: BrowserColorGradeLayer[] = [];
	for (const effect of filterStack.effects) {
		if (!effect.enabled) continue;
		// Null when a cube the effect refers to is missing: nothing is drawn
		// for it, and the store reports the missing cube.
		const color = resolveFilterEffectColor({ color: effect.color });
		if (!color) continue;
		const lut = color.lut?.enabled && color.lut.cube ? color.lut : undefined;
		const multiPass = color.multiPass?.enabled ? color.multiPass : undefined;
		if (!lut && !multiPass) continue;
		layers.push({
			settings: {
				...DEFAULT_MEDIA_COLOR_SETTINGS,
				enabled: true,
				lut: lut ?? DEFAULT_MEDIA_COLOR_SETTINGS.lut,
				multiPass,
			},
			masks: [],
		});
	}
	return layers;
}
