import type { MediaColorSettings, TimelineTrack } from "@/types/timeline";
import type { MediaItem } from "@/stores/media/media-store-types";
import { generateUUID } from "@/types/timeline";
import { DEFAULT_MEDIA_COLOR_SETTINGS } from "./color-properties";
import {
	notifyUserLibraryChanged,
	USER_LIBRARY_NAMESPACES,
} from "@/lib/user-library/user-library-events";

export const COLOR_PRESET_STORAGE_KEY = "qcut-color-presets";
export const COLOR_PRESETS_CHANGED_EVENT = "qcut:color-presets-changed";

export interface SavedColorPreset {
	id: string;
	name: string;
	createdAt: string;
	color: MediaColorSettings;
}

export function parseColorPreset({
	value,
}: {
	value: unknown;
}): SavedColorPreset | null {
	if (
		typeof value !== "object" ||
		value === null ||
		typeof (value as Partial<SavedColorPreset>).id !== "string" ||
		typeof (value as Partial<SavedColorPreset>).name !== "string" ||
		typeof (value as Partial<SavedColorPreset>).color !== "object"
	) {
		return null;
	}
	return value as SavedColorPreset;
}

export function loadColorPresets(): SavedColorPreset[] {
	if (typeof localStorage === "undefined") return [];
	try {
		const stored: unknown = JSON.parse(
			localStorage.getItem(COLOR_PRESET_STORAGE_KEY) ?? "[]"
		);
		if (!Array.isArray(stored)) return [];
		return stored
			.map((value) => parseColorPreset({ value }))
			.filter((preset): preset is SavedColorPreset => preset !== null);
	} catch {
		return [];
	}
}

export function persistColorPresets({
	presets,
}: {
	presets: SavedColorPreset[];
}) {
	localStorage.setItem(COLOR_PRESET_STORAGE_KEY, JSON.stringify(presets));
	window.dispatchEvent(new Event(COLOR_PRESETS_CHANGED_EVENT));
	notifyUserLibraryChanged({
		namespace: USER_LIBRARY_NAMESPACES.colorPresets,
	});
}

export function getGradeTargets({
	tracks,
	mediaItems,
	sourceId,
}: {
	tracks: TimelineTrack[];
	mediaItems: Pick<MediaItem, "id" | "type">[];
	sourceId: string;
}) {
	const visualIds = new Set(
		mediaItems
			.filter(({ type }) => type === "image" || type === "video")
			.map(({ id }) => id)
	);
	return tracks.flatMap((track) => {
		if (track.locked || track.type !== "media") return [];
		return track.elements.flatMap((element) => {
			if (
				element.type !== "media" ||
				element.id === sourceId ||
				!visualIds.has(element.mediaId)
			)
				return [];
			return [{ trackId: track.id, element }];
		});
	});
}

/** Mask IDs and animation frames belong to the destination clip. */
export function copyGradeToClip({
	source,
	target,
}: {
	source: MediaColorSettings;
	target?: MediaColorSettings;
}): MediaColorSettings {
	return structuredClone({
		...source,
		mask: target?.mask ?? DEFAULT_MEDIA_COLOR_SETTINGS.mask,
		keyframes: target?.keyframes ?? {},
		curveShapeKeyframes: target?.curveShapeKeyframes ?? {},
	});
}

export function createColorPreset({
	settings,
	name,
}: {
	settings: MediaColorSettings;
	name?: string;
}): SavedColorPreset {
	const createdAt = new Date().toISOString();
	return {
		id: `color-preset-${generateUUID()}`,
		name:
			name?.trim() || `Color preset ${new Date(createdAt).toLocaleString()}`,
		createdAt,
		color: copyGradeToClip({ source: settings }),
	};
}
