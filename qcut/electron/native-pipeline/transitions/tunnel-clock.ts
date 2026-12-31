const clockStep = /^(0|[1-9][0-9]{0,2}):([1-9][0-9]{0,4})$/;

export function parseTunnelClock({ value }: { value: unknown }) {
	// At most 200 entries of the form "199:60000" and their separators.
	if (typeof value !== "string" || value.length > 1999) {
		throw new Error("Invalid --tunnel-clock schedule.");
	}
	let lastTile = -1;
	let lastTime = 0;
	for (const token of value.split(",")) {
		const step = clockStep.exec(token);
		if (!step) {
			throw new Error(
				"--tunnel-clock expects tile:ms pairs such as 20:1,150:2."
			);
		}
		const tile = Number(step[1]);
		const time = Number(step[2]);
		if (tile <= lastTile || tile >= 200 || time <= lastTime || time > 60000) {
			throw new Error(
				"--tunnel-clock requires increasing tile indices (0–199) and elapsed milliseconds (1–60000)."
			);
		}
		lastTile = tile;
		lastTime = time;
	}
	return value;
}
