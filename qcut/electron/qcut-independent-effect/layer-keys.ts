import { cubic } from "./seek-keyframes.js";
import type { Pose } from "./layer-composition.js";

interface Key {
	start: number;
	end: number;
	from: number;
	to: number;
	hold?: boolean;
	relative?: boolean;
	sample?: ({ progress }: { progress: number }) => number;
	curve?: readonly [number, number, number, number];
}

export function trackValue({
	keys,
	time,
	subdivisions = 10,
}: {
	keys: readonly [Key, ...Key[]];
	time: number;
	subdivisions?: 10 | 14 | 17;
}) {
	for (const {
		start,
		end,
		from,
		to,
		hold,
		relative,
		sample,
		curve = [0.33333333, 0, 0.66666667, 1],
	} of keys) {
		if (time < start) return from;
		if (time >= end) continue;
		if (hold || (from === to && !relative && !sample)) return from;
		const progress = (time - start) / (end - start);
		const [x1, y1, x2, y2] = curve;
		let low = 0,
			high = 1;
		// Lumi samples the final midpoint even at segment start. Exporters stop at 0.001, 0.0001 or 0.00001.
		for (let j = 0; j < subdivisions; j++) {
			const t = (low + high) / 2;
			if (cubic({ a: 0, b: x1, c: x2, d: 1, t }) <= progress) low = t;
			else high = t;
		}
		const amount = cubic({
			a: 0,
			b: y1,
			c: y2,
			d: relative ? 0 : 1,
			t: (low + high) / 2,
		});
		if (sample) return sample({ progress: amount });
		return relative ? from + amount : from + (to - from) * amount;
	}
	return keys[keys.length - 1].to;
}

interface Layout {
	aspect: number;
	poses: readonly (Pose & { clamp?: boolean })[];
}
export function closestLayout({
	layouts,
	aspect,
}: {
	layouts: readonly [Layout, ...Layout[]];
	aspect: number;
}) {
	return layouts.reduce<Layout>(
		(a, b) =>
			Math.abs(aspect - a.aspect) < Math.abs(aspect - b.aspect) ? a : b,
		layouts[0]
	).poses;
}
