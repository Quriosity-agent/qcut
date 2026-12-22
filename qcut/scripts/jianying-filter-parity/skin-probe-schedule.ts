// Neither profiles nor frames may overlap in the timing and reset measurements.
export function measureInOrder<T, R>({
	items,
	measure,
}: {
	items: readonly T[];
	measure: (entry: { item: T; index: number }) => Promise<R>;
}) {
	return items.reduce(async (pending, item, index) => {
		const measured = await pending;
		measured.push(await measure({ item, index }));
		return measured;
	}, Promise.resolve<R[]>([]));
}

export function skinProbeSchedules({ times }: { times: number[] }) {
	if (
		times.length < 3 ||
		times.some(
			(t, i) => !Number.isFinite(t) || t < 0 || (i > 0 && t <= times[i - 1])
		)
	)
		throw new Error("Expected at least three distinct ordered frame times.");
	const baseline = times.map((time, index) => ({ index, time }));
	const held = Array.from({ length: 4 }, () => baseline[0]);
	return [
		{ name: "continuous", delayMs: 0, frames: baseline },
		{
			name: "fixed-time",
			delayMs: 0,
			frames: baseline.map((frame) => ({ ...frame, time: times[0] })),
		},
		{
			name: "jump-back",
			delayMs: 0,
			frames: baseline.map((frame, i) => ({
				...frame,
				time: i === 1 ? frame.time + 7 : i === 2 ? 0 : frame.time,
			})),
		},
		{ name: "hold-first", delayMs: 0, frames: [...held, ...baseline] },
		{ name: "delayed", delayMs: 250, frames: baseline },
	];
}
