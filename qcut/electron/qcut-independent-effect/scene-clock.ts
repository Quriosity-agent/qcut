export type SceneClock =
	| "oscillation"
	| "trails"
	| "grid"
	| "pulse"
	| "beat"
	| "rhythm"
	| "radial";

export function tween({
	ms,
	start,
	span,
}: {
	ms: number;
	start: number;
	span: number;
}) {
	// On direct seeks the first 10 ms of each tween still use its initial value.
	return ms <= start + 10 ? 0 : Math.min(1, (ms - start) / span);
}

const ghostKeys = [
	[50, 0, 0],
	[380, 0.035, 0.72],
	[880, 0.001, 0.02],
	[1500, 0.032, 0.68],
	[2950, 0, 0],
] as const;

function oscillation({ ms }: { ms: number }) {
	const k = Math.max(
		1,
		ghostKeys.findIndex(([time]) => time >= ms)
	);
	if (ms >= 2950) return { progress: 0, intensity: 0 };
	const [a, x, y] = ghostKeys[k - 1],
		[b, u, v] = ghostKeys[k];
	const blend =
		0.5 - 0.5 * Math.cos(Math.PI * tween({ ms, start: a, span: b - a }));
	const t = 3 * tween({ ms, start: 50, span: 2900 });
	// Fold the oscillating scale into amplitude to keep two uniforms per frame.
	const scale = 0.75 + 0.25 * Math.abs(Math.sin(t * 2 * Math.PI * 1.2));
	return {
		progress: scale * (x + (u - x) * blend),
		intensity: y + (v - y) * blend,
	};
}

function exposure({ ms }: { ms: number }) {
	let intensity = 0;
	for (const start of [200, 1100, 2000]) {
		intensity +=
			tween({ ms, start, span: 200 }) -
			tween({ ms, start: start + 200, span: 200 });
	}
	return { progress: ms, intensity };
}

export function sceneClock({
	clock,
	phase,
}: {
	clock: SceneClock;
	phase: number;
}) {
	const ms = 3000 * phase;
	switch (clock) {
		case "rhythm": {
			const beat = Math.min(4, Math.ceil((ms - 10) / 600) - 1);
			return {
				progress: (ms > 10 ? ms : 2.48) / 30,
				intensity: beat < 1 ? -1 : Math.min(1, (ms - beat * 600) / 400),
			};
		}
		case "grid":
			return {
				progress: 1.2 * tween({ ms: 1200 * phase, start: 50, span: 1100 }),
				intensity: 0,
			};
		case "trails":
			return {
				progress: 3.5 * tween({ ms: 3600 * phase, start: 50, span: 3500 }),
				intensity: 0,
			};
		case "beat":
			return {
				progress: 3 * tween({ ms, start: 0, span: 3000 }),
				intensity: 0,
			};
		case "oscillation":
			return oscillation({ ms });
		case "pulse":
			return exposure({ ms });
		case "radial": {
			const t = tween({ ms, start: 50, span: 2900 });
			const half =
				ms <= 1500
					? tween({ ms, start: 50, span: 1450 })
					: 1 - tween({ ms, start: 1500, span: 1450 });
			return { progress: t * 3, intensity: Math.sin(Math.PI * 0.5 * half) };
		}
	}
}
