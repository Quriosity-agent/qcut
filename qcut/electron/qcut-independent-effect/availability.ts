import { mapWithConcurrency } from "../lib/map-with-concurrency.js";

export interface EffectSelection {
	effectIds?: ReadonlySet<string>;
	signal?: AbortSignal;
}

export function selectedProfiles<Profile extends { effectId: string }>({
	profiles,
	selection,
}: {
	profiles: readonly Profile[];
	selection: EffectSelection;
}) {
	const { effectIds, signal } = selection;
	signal?.throwIfAborted();
	return effectIds
		? profiles.filter(({ effectId }) => effectIds.has(effectId))
		: profiles;
}

export async function checkProfiles<
	Profile extends { effectId: string },
	Key extends string,
>({
	profiles,
	selection,
	check,
}: {
	profiles: readonly Profile[];
	selection: EffectSelection;
	check: (options: { profile: Profile }) => Promise<Key | undefined>;
}): Promise<Set<Key>> {
	const items = selectedProfiles({ profiles, selection });
	// One material can contain dozens of textures. Never hold the entire catalog in memory.
	const result = await mapWithConcurrency({
		items,
		limit: 4,
		task: ({ item }) => {
			selection.signal?.throwIfAborted();
			return check({ profile: item });
		},
	});
	selection.signal?.throwIfAborted();
	const ready = new Set<Key>();
	for (const key of result) if (key !== undefined) ready.add(key);
	return ready;
}
