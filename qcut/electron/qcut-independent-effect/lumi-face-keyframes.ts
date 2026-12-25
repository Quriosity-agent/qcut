import type { LumiFaceProfile } from "./lumi-face-profile.js";
interface Curve {
	x1: number;
	x2: number;
	y1: number;
	y2: number;
}

function cubic({ a, b, t }: { a: number; b: number; t: number }) {
	const u = 1 - t;
	return 3 * a * u * u * t + 3 * b * u * t * t + t ** 3;
}

function progress({
	seconds,
	start,
	end,
	curve,
}: {
	seconds: number;
	start: number;
	end: number;
	curve: Curve;
}) {
	if (seconds < start) return 0;
	if (seconds >= end) return 1;
	const x = (seconds - start) / (end - start);
	let low = 0;
	let high = 1;
	// The AE player uses the midpoint after ten bisections even on a linear time axis.
	for (let i = 0; i < 10; i++) {
		const t = (low + high) / 2;
		if (cubic({ a: curve.x1, b: curve.x2, t }) > x) high = t;
		else low = t;
	}
	return cubic({ a: curve.y1, b: curve.y2, t: (low + high) / 2 });
}

const bounceCurve = { x1: 0.33333333, x2: 0.66666667, y1: 0, y2: 1 };
const fadeCurve = { x1: 0.33333333, x2: 0.666666668, y1: 0, y2: 0.799703703 };
const earCurve = { ...fadeCurve, y2: 0.254611779 };
const seekCurve = {
	x1: 0.166666667,
	x2: 0.833333333,
	y1: 0.166666667,
	y2: 0.833333333,
};

export function faceSequenceTime({
	seconds,
	extended,
}: {
	/** Speed-adjusted composition time. */
	seconds: number;
	extended: boolean;
}) {
	const end = extended ? 91 / 30 : 3;
	return (
		end * progress({ seconds: seconds % 3, start: 0, end, curve: seekCurve })
	);
}

function bounce({ seconds }: { seconds: number }) {
	if (seconds >= 0.4) return 1.6;
	const [start, end, from, to] =
		seconds < 0.16
			? [0, 0.16, 0.43, 2.208]
			: seconds < 0.32
				? [0.16, 0.32, 2.208, 0.89266667]
				: [0.32, 0.4, 0.89266667, 1.6];
	return (
		from + (to - from) * progress({ seconds, start, end, curve: bounceCurve })
	);
}

export function faceLayerKeyframes({
	seconds,
	layer,
	size,
	animation,
}: {
	/** Speed-adjusted composition time. */
	seconds: number;
	layer: number;
	size: number;
	animation: LumiFaceProfile["animation"];
}) {
	const time = seconds % 3;
	if (animation === "message") {
		const timing =
			layer === 0
				? { seconds: time, start: 0.4, end: 0.833333 }
				: { seconds: time, start: 0.166667, end: 0.6 };
		const opacity = progress({ ...timing, curve: fadeCurve });
		if (layer === 0) return { size, opacity };
		const scale = 1 + 0.76895307 * progress({ ...timing, curve: earCurve });
		return { size: (size * scale) / 1.768953, opacity };
	}
	if (animation === "bounce") {
		// This slider offsets the animation and can reverse the quad at small sizes.
		return { size: size + (bounce({ seconds: time }) - 1.6), opacity: 1 };
	}
	return { size, opacity: 1 };
}
