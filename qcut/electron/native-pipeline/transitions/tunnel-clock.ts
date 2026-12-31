const clockStep = /^(0|[1-9][0-9]{0,2}):([1-9][0-9]{0,4})$/;

export function parseTunnelClock({ value }: { value: unknown }) {
	return parseTweenClock({ value, flag: "--tunnel-clock" });
}

export function parseTweenClock({
	value,
	tracks = 200,
	flag = "--tween-clock",
}: {
	value: unknown;
	tracks?: number;
	flag?: "--tunnel-clock" | "--tween-clock";
}) {
	// At most 200 entries of the form "199:60000" and their separators.
	if (typeof value !== "string" || value.length > 1999) {
		throw new Error(`Invalid ${flag} schedule.`);
	}
	let lastTile = -1;
	let lastTime = 0;
	for (const token of value.split(",")) {
		const step = clockStep.exec(token);
		if (!step) {
			throw new Error(`${flag} expects index:ms pairs such as 1:1,3:2.`);
		}
		const tile = Number(step[1]);
		const time = Number(step[2]);
		if (
			tile <= lastTile ||
			tile >= tracks ||
			time <= lastTime ||
			time > 60000
		) {
			throw new Error(
				`${flag} requires increasing indices (0–${tracks - 1}) and elapsed milliseconds (1–60000).`
			);
		}
		lastTile = tile;
		lastTime = time;
	}
	return value;
}
