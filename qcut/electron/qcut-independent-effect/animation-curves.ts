import {
	list,
	numbers,
	readAnimationLiteral,
	table,
	type AnimationValue,
	type AnimationTable,
} from "./animation-literal.js";
import { cubic } from "./seek-keyframes.js";

function evaluate({
	start,
	end,
	outgoing,
	incoming,
	iterations,
	seconds,
}: {
	start: number[];
	end: number[];
	outgoing: number[];
	incoming: number[];
	iterations: 8 | 17;
	seconds: number;
}) {
	let lo = 0,
		hi = 1;
	const value = ({ axis, t }: { axis: number; t: number }) =>
		cubic({
			a: start[axis],
			b: outgoing[axis],
			c: incoming[axis],
			d: end[axis],
			t,
		});
	for (let k = 0; k < iterations; k++) {
		const t = (lo + hi) / 2;
		if (value({ axis: 0, t }) > seconds) hi = t;
		else lo = t;
	}
	return value({ axis: 1, t: (lo + hi) / 2 });
}

function point(data: AnimationValue) {
	const result = numbers(data);
	if (result.length !== 2) throw new Error("Expected an animation handle.");
	return result;
}

function scalarHandles({ curve }: { curve: AnimationTable }) {
	if (curve.c === undefined)
		return { out: list(curve.o).map(point), into: list(curve.i).map(point) };
	const pairs = list(curve.c).map(numbers);
	if (pairs.some((pair) => pair.length !== 4))
		throw new Error("Invalid compact animation handles.");
	return {
		out: pairs.map((pair) => pair.slice(0, 2)),
		into: pairs.map((pair) => pair.slice(2)),
	};
}

function segment({
	key,
	after,
	curve,
	spatial,
	iterations,
}: {
	key: number[];
	after: number[];
	curve: AnimationTable;
	spatial: boolean;
	iterations: 8 | 17;
}) {
	if (curve.hold || curve.h === true) return () => key.slice(1);
	if (!spatial) {
		const { out, into } = scalarHandles({ curve });
		if (out.length !== key.length - 1 || into.length !== out.length)
			throw new Error("Animation curve dimension mismatch.");
		return ({ seconds }: { seconds: number }) =>
			out.map((outgoing, k) =>
				evaluate({
					start: [key[0], key[k + 1]],
					end: [after[0], after[k + 1]],
					outgoing,
					incoming: into[k],
					iterations,
					seconds,
				})
			);
	}
	const outgoing = point(curve.o),
		incoming = point(curve.i);
	const [distance, ...position] = list(curve.p).map(numbers);
	if (
		!distance ||
		distance.length < 2 ||
		distance.some((s, k) => k > 0 && s < distance[k - 1]) ||
		position.length !== key.length - 1 ||
		position.some((axis) => axis.length !== distance.length)
	)
		throw new Error("Invalid animation distance table.");
	return ({ seconds }: { seconds: number }) => {
		const target = evaluate({
			start: [key[0], 0],
			end: [after[0], distance[distance.length - 1]],
			outgoing,
			incoming,
			iterations,
			seconds,
		});
		let lo = 0,
			hi = distance.length - 1;
		while (hi - lo > 1) {
			const mid = Math.floor((lo + hi) / 2);
			if (distance[mid] < target) lo = mid;
			else hi = mid;
		}
		const d = distance[hi] - distance[lo];
		const t =
			d === 0 ? 0 : Math.max(0, Math.min(1, (target - distance[lo]) / d));
		return position.map((axis) => axis[lo] + (axis[hi] - axis[lo]) * t);
	};
}

export function animationCurve({
	track,
	iterations = 8,
}: {
	track: AnimationTable;
	iterations?: 8 | 17;
}) {
	const keys = list(track.k).map(numbers);
	const curves = list(track.s);
	if (
		keys.length === 0 ||
		curves.length !== keys.length - 1 ||
		keys.some(
			(key, j) =>
				key.length < 2 ||
				key.length !== keys[0].length ||
				(j > 0 && key[0] <= keys[j - 1][0])
		)
	)
		throw new Error("Invalid animation keyframes.");
	const intervals = curves.map((curve, j) =>
		segment({
			key: keys[j],
			after: keys[j + 1],
			curve: table(curve),
			spatial: track.spatial === true,
			iterations,
		})
	);
	return ({ seconds }: { seconds: number }) => {
		if (seconds <= keys[0][0]) return keys[0].slice(1);
		const i = keys.findIndex((key) => seconds < key[0]);
		return i < 0
			? keys[keys.length - 1].slice(1)
			: intervals[i - 1]({ seconds });
	};
}

export function readCurveSet({
	text,
	name,
	tracks,
	iterations,
}: {
	text: string;
	name: string;
	tracks: string[];
	iterations?: 8 | 17;
}) {
	const data = table(readAnimationLiteral({ text, name }));
	return tracks.map((k) =>
		animationCurve({ track: table(data[k]), iterations })
	);
}
