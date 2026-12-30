import {
	STANDARD_TRANSITION_BINDINGS,
	matchesStandardSettings,
} from "./standard-transition-bindings.js";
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

const standardHostIds = new Set(
	Array.from(STANDARD_TRANSITION_BINDINGS.values(), ({ hostId }) => hostId)
);

export const STANDARD_LAB_PRESETS = [
	...BUILTIN_TRANSITIONS,
	...METAL_CATALOG,
	...MEDIA_CATALOG,
].filter(({ id }) => standardHostIds.has(id));

function activePresetsById() {
	return new Map(INDEPENDENT_TRANSITIONS.map((preset) => [preset.id, preset]));
}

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

let activeById = activePresetsById();

// A standard check is numbered when it starts, a complete list when it arrives.
// So a check that finishes late cannot overwrite a newer result.
let lastCheck = 0;
let activeCheck = 0;

export function syncRendererMediaPresets({
	nativeIds,
}: {
	nativeIds: readonly string[];
}) {
	activeCheck = ++lastCheck;
	INDEPENDENT_TRANSITIONS = withAvailableMedia({ nativeIds });
	activeById = activePresetsById();
}

// The check covers only the hosts of the standard cards. Other optional IDs
// keep their state, including a rejection that only a full inspection can lift.
export function beginStandardCheck() {
	const check = ++lastCheck;
	return ({ nativeIds }: { nativeIds: readonly string[] }) => {
		if (check > activeCheck) {
			const others = INDEPENDENT_TRANSITIONS.filter(
				({ id }) => !standardHostIds.has(id)
			);
			syncRendererMediaPresets({
				nativeIds: [...others.map(({ nativeId }) => nativeId), ...nativeIds],
			});
			// The result is only as new as the start of its check.
			activeCheck = check;
		}
		// Report what the resolvers use, also when a newer result was kept.
		const active = STANDARD_LAB_PRESETS.filter(({ id }) => activeById.has(id));
		return active.map(({ nativeId }) => nativeId);
	};
}

export function resolveIndependentPreset({ value }: { value: string }) {
	if (value === "lab-quint-move-left") return MOVE_LEFT;
	const binding = STANDARD_TRANSITION_BINDINGS.get(value);
	if (binding) return activeById.get(binding.hostId);
	return INDEPENDENT_TRANSITIONS.find(
		(preset) =>
			value === preset.id ||
			value === preset.localizedName.trim() ||
			value === preset.localizedName
	);
}

export function isStandardTransitionAlias({ presetId }: { presetId: string }) {
	return STANDARD_TRANSITION_BINDINGS.has(presetId);
}

export function resolveIndependentTimelinePreset({
	platform,
	presetId,
	engine,
	packageHash,
	tuningKeyframes,
	portableTimingOnly,
	...settings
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
	const binding = STANDARD_TRANSITION_BINDINGS.get(
		labSlide ? MOVE_LEFT.id : presetId
	);
	if (binding) {
		// Only the original lab slide is also supported in a source build.
		if (platform !== "darwin" && !(labSlide && platform === undefined))
			return undefined;
		if (
			(!labSlide && portableTimingOnly) ||
			(engine !== undefined && engine !== "qcut") ||
			packageHash !== undefined ||
			tuningKeyframes !== undefined ||
			!matchesStandardSettings({ binding, settings })
		) {
			return undefined;
		}
		return activeById.get(binding.hostId);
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
