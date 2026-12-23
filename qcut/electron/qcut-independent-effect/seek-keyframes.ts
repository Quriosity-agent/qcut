interface KeySegment {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	first: number;
	last: number;
	from: number;
	to: number;
}

export function cubic({
	a,
	b,
	c,
	d,
	t,
}: {
	a: number;
	b: number;
	c: number;
	d: number;
	t: number;
}) {
	const u = 1 - t;
	return a * u * u * u + 3 * b * u * u * t + 3 * c * u * t * t + d * t * t * t;
}

export function ease({
	segment,
	progress,
}: {
	segment: Pick<KeySegment, "x1" | "x2" | "y1" | "y2">;
	progress: number;
}) {
	let lo = 0,
		hi = 1;
	// The editor stops at a tolerance of 1e-4, including on keyframe boundaries.
	for (let iteration = 0; iteration < 14; iteration++) {
		const t = (lo + hi) / 2;
		if (cubic({ a: 0, b: segment.x1, c: segment.x2, d: 1, t }) > progress)
			hi = t;
		else lo = t;
	}
	return cubic({ a: 0, b: segment.y1, c: segment.y2, d: 1, t: (lo + hi) / 2 });
}

function sample({ track, frame }: { track: KeySegment[]; frame: number }) {
	if (frame < track[0].first) return track[0].from;
	const segment = track.find(({ last }) => last > frame);
	if (!segment) return track[track.length - 1].to;
	const progress = (frame - segment.first) / (segment.last - segment.first);
	const factor = ease({ segment, progress });
	return segment.from * (1 - factor) + segment.to * factor;
}

// Extract numeric animation data from a pinned package without executing Lua.
export function readSeekTracks({
	text,
	counts,
	vectorAxis = 1,
}: {
	text: string;
	counts: readonly number[];
	vectorAxis?: 0 | 1;
}) {
	const tracks: KeySegment[][] = [];
	let current: KeySegment[] | undefined;
	let frames = 0;
	let partial = "";
	for (const raw of text.split("\n")) {
		const line = partial + raw.replace(/\s+/g, "");
		partial = "";
		if (line.startsWith('["ADBE_')) {
			current = [];
			tracks.push(current);
			continue;
		}
		if (!current) continue;
		if (line.startsWith("},")) {
			current = undefined;
			continue;
		}
		if (!line.startsWith("{{")) continue;
		if (!line.endsWith("},},},")) {
			partial = line;
			continue;
		}
		const n = line.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)?.map(Number);
		if (!n || ![8, 12].includes(n.length) || !n.every(Number.isFinite))
			throw new Error("Invalid animation values.");
		const [x1, y1, x2, y2, first, last] = n;
		const prior = current.at(-1);
		if (last <= first || (prior && prior.last !== first))
			throw new Error("Invalid animation interval.");
		const [from, to] =
			n.length === 8 ? [n[6], n[7]] : [n[6 + vectorAxis], n[9 + vectorAxis]];
		current.push({ x1, y1, x2, y2, first, last, from, to });
		frames = Math.max(frames, last);
	}
	if (
		partial ||
		!frames ||
		counts.length !== tracks.length ||
		tracks.some((t, i) => !t.length || t.length !== counts[i])
	)
		throw new Error("Missing animation tracks.");
	return ({ progress }: { progress: number }) =>
		tracks.map((track) => sample({ track, frame: progress * frames }));
}
