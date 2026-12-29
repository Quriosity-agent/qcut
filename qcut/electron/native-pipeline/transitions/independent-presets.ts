import { installedMediaIds } from "./ae-media-catalog.js";
import {
	INDEPENDENT_CATALOG,
	MEDIA_CATALOG,
	METAL_CATALOG,
} from "./independent-catalog.js";

// Pin the resource version. A translated title can name several unrelated effects.
export const MOVE_LEFT = {
	id: "move-left",
	name: "Quint Move Left",
	localizedName: "左移",
	defaultDuration: 1,
	nativeId: "jianying-local-6726711499676455435",
	packageHash: "0f270429a317b5db68d2b0f18255f5f5",
} as const;

export const PAGE_TURN = {
	id: "page-turn",
	name: "Page Turn",
	localizedName: "翻页",
	defaultDuration: 0.5,
	nativeId: "jianying-local-6747979085894390279",
	packageHash: "8bed2cd10ef9673107511b411b8179a1",
} as const;

const BUILTIN_TRANSITIONS = [
	MOVE_LEFT,
	PAGE_TURN,
	...INDEPENDENT_CATALOG,
] as const;
export type IndependentPreset = (typeof BUILTIN_TRANSITIONS)[number];

export const STANDARD_LAB_PRESETS = [
	MOVE_LEFT,
	PAGE_TURN,
	...INDEPENDENT_CATALOG.filter(({ id }) => id === "move-right"),
] as const;

const standardById = new Map<string, IndependentPreset>(
	STANDARD_LAB_PRESETS.map((preset) => [
		preset.id === PAGE_TURN.id ? "page-flip" : preset.id,
		preset,
	])
);

export function withAvailableMedia({
	nativeIds,
}: {
	nativeIds: readonly string[];
}): readonly IndependentPreset[] {
	const available = new Set(nativeIds);
	return [
		...BUILTIN_TRANSITIONS,
		...METAL_CATALOG.filter(({ nativeId }) => available.has(nativeId)),
		...MEDIA_CATALOG.filter(({ nativeId }) => available.has(nativeId)),
	];
}

export function localOptionalIds() {
	const media = installedMediaIds();
	if (typeof process === "undefined" || process.platform !== "darwin")
		return media;
	return [...media, ...METAL_CATALOG.map(({ nativeId }) => nativeId)];
}

export let INDEPENDENT_TRANSITIONS = withAvailableMedia({
	nativeIds: localOptionalIds(),
});

export function syncRendererMediaPresets({
	nativeIds,
}: {
	nativeIds: readonly string[];
}) {
	INDEPENDENT_TRANSITIONS = withAvailableMedia({ nativeIds });
}

export function resolveIndependentPreset({ value }: { value: string }) {
	if (value === "lab-quint-move-left") return MOVE_LEFT;
	const standard = standardById.get(value);
	if (standard) return standard;
	return INDEPENDENT_TRANSITIONS.find(
		(preset) =>
			value === preset.id ||
			value === preset.localizedName.trim() ||
			value === preset.localizedName
	);
}

export function isStandardTransitionAlias({ presetId }: { presetId: string }) {
	return standardById.has(presetId);
}

export function resolveIndependentTimelinePreset({
	platform,
	presetId,
	engine,
	packageHash,
	type,
	direction,
	easing,
	tuning,
	tuningKeyframes,
	portableTimingOnly,
	maskShape,
}: {
	platform?: string;
	presetId: string;
	engine?: string;
	packageHash?: string;
	type?: string;
	direction?: string;
	easing?: string;
	tuning?: { intensity?: number; frequency?: number; tint?: string };
	tuningKeyframes?: unknown;
	portableTimingOnly?: boolean;
	maskShape?: string;
}): IndependentPreset | undefined {
	const labSlide = presetId === "lab-quint-move-left";
	const standard = labSlide ? MOVE_LEFT : standardById.get(presetId);
	if (standard) {
		// The packaged C++ host is macOS-only. Keep the lab slide available to source builds.
		const sourceLabSlide = labSlide && platform === undefined;
		if (platform !== "darwin" && !sourceLabSlide) return undefined;
		if (
			(!labSlide && portableTimingOnly) ||
			(engine !== undefined && engine !== "qcut") ||
			packageHash !== undefined ||
			maskShape !== undefined ||
			tuningKeyframes !== undefined ||
			tuning?.tint !== undefined ||
			tuning?.frequency !== undefined
		) {
			return undefined;
		}

		if (standard.id === PAGE_TURN.id) {
			return type === "page-flip" &&
				direction === "left" &&
				easing === "linear" &&
				tuning?.intensity === 0.7
				? PAGE_TURN
				: undefined;
		}
		// Direction names the incoming edge, opposite to the travel of the picture.
		const incomingEdge = standard.id === MOVE_LEFT.id ? "right" : "left";
		return type === "push" &&
			direction === incomingEdge &&
			easing === "easeInOutQuint" &&
			tuning?.intensity === undefined
			? standard
			: undefined;
	}
	if (engine && engine !== "jianying-local") return undefined;
	const preset = INDEPENDENT_TRANSITIONS.find(
		(item) => item.nativeId === presetId
	);
	if (!preset) return undefined;
	if (engine === "jianying-local" && !packageHash) {
		throw new Error(
			`Local Jianying transition package identity is missing: ${presetId}`
		);
	}
	if (packageHash !== undefined && packageHash !== preset.packageHash) {
		throw new Error(`Local Jianying transition package changed: ${presetId}`);
	}
	// Keep the four-band approximation available only for explicit independent renders.
	return preset.id === "seq-convergence" ? undefined : preset;
}
