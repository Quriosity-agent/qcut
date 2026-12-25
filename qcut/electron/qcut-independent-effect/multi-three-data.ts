import { z } from "zod";
import { cubic } from "./seek-keyframes.js";

const num = z.number().finite();
const size = num.int().positive().max(8192);
const vec = z.array(num).min(1).max(4);
const vector = z.union([num, vec]);
const handle = z.object({ x: vector, y: vector });
const key = z.object({
	t: num,
	s: vec,
	i: handle.optional(),
	o: handle.optional(),
});
const channel = z.discriminatedUnion("a", [
	z.object({ a: z.literal(0), k: vector }),
	z.object({
		a: z.literal(1),
		k: z
			.array(key)
			.min(1)
			.max(1024)
			.refine(
				(keys) =>
					keys.every(
						(k, index) =>
							index === keys.length - 1 ||
							Boolean(k.i && k.o && k.t < keys[index + 1].t)
					),
				"Invalid composition keyframe order or handles."
			),
	}),
]);
const split = z.object({
	s: z.literal(true),
	x: channel,
	y: channel,
	z: channel,
});
const fixed = z.object({ a: z.literal(0), k: z.tuple([num, num, num]) });
const props = z.object({
	p: z.union([channel, split]),
	a: fixed.optional(),
	s: channel.optional(),
	rx: channel,
	ry: channel,
	rz: channel,
	or: channel,
	o: channel.optional(),
});
const effect = z.object({
	ef: z.array(z.object({ nm: z.string(), v: z.unknown() })).max(256),
});
const layer = z.object({
	ind: size,
	ty: num.int(),
	parent: size.optional(),
	ip: num,
	op: num,
	refId: z.string().optional(),
	ddd: num,
	ks: z.unknown(),
	pe: z.object({ a: z.literal(0), k: num.positive() }).optional(),
	ef: z.array(effect).max(12).optional(),
});
const scene = z.object({
	w: size,
	h: size,
	fr: num.positive(),
	ip: num,
	op: num,
	timeAdaptMode: z.literal("loop").optional(),
	adaptMode: z.enum(["width", "height", "min", "max"]),
	layers: z.array(layer).min(2).max(64),
	slots: z
		.array(z.object({ asset_id: z.string() }))
		.min(1)
		.max(10),
	assets: z
		.array(
			z.object({
				id: z.string(),
				w: size,
				h: size,
				layers: z
					.array(
						z.object({
							refId: z.string().optional(),
							ef: z.array(effect).max(12).optional(),
						})
					)
					.max(8)
					.optional(),
			})
		)
		.max(32),
});
export type ThreeScene = z.infer<typeof scene>;
type Channel = z.infer<typeof channel>;
type Key = z.infer<typeof key>;
function axisOf({ value, axis }: { value: number | number[]; axis: number }) {
	if (typeof value === "number") return value;
	const n = value[value.length === 1 ? 0 : axis];
	if (n === undefined) throw new Error("Missing composition axis.");
	return n;
}
function fraction({ key, t, axis }: { key: Key; t: number; axis: number }) {
	if (!key.i || !key.o) throw new Error("Missing composition curve.");
	const x1 = axisOf({ value: key.o.x, axis }),
		x2 = axisOf({ value: key.i.x, axis }),
		y1 = axisOf({ value: key.o.y, axis }),
		y2 = axisOf({ value: key.i.y, axis });
	if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1)
		throw new Error("Invalid composition curve timing.");
	if (x1 === y1 && x2 === y2) return t;
	let lo = 0,
		hi = 1;
	for (let j = 0; j < 24; j++) {
		const u = (lo + hi) / 2;
		if (cubic({ a: 0, b: x1, c: x2, d: 1, t: u }) > t) hi = u;
		else lo = u;
	}
	return cubic({ a: 0, b: y1, c: y2, d: 1, t: (lo + hi) / 2 });
}
export function readChannel({ value }: { value: unknown }) {
	return channel.parse(value);
}
export function sampleThree({
	property,
	frame,
	axis = 0,
	angle = false,
}: {
	property: Channel;
	frame: number;
	axis?: number;
	angle?: boolean;
}) {
	if (property.a === 0) return axisOf({ value: property.k, axis });
	const keys = property.k;
	let lo = 0,
		hi = keys.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (keys[mid].t <= frame) lo = mid + 1;
		else hi = mid;
	}
	const index = Math.max(0, lo - 1);
	const k = keys[index];
	const a = axisOf({ value: k.s, axis });
	if (lo === 0 || lo === keys.length || frame === k.t) return a;
	const next = keys[lo];
	const b = axisOf({ value: next.s, axis });
	const delta = b - a;
	if (delta === 0) return a;
	const t = fraction({ key: k, axis, t: (frame - k.t) / (next.t - k.t) });
	// Orientation takes the short arc. Rotation tracks can contain whole revolutions.
	return (
		a +
		(angle && Math.abs(delta) > 180 ? delta - Math.sign(delta) * 360 : delta) *
			t
	);
}
export function parseThree({ data }: { data: unknown }) {
	const s = scene.parse(data);
	const ids = new Set(s.layers.map((l) => l.ind));
	if (
		s.op <= s.ip + 1 ||
		ids.size !== s.layers.length ||
		new Set(s.assets.map((v) => v.id)).size !== s.assets.length ||
		new Set(s.slots.map((v) => v.asset_id)).size !== s.slots.length
	)
		throw new Error("Invalid composition.");
	return s;
}
export function poseChannels({ value }: { value: unknown }) {
	return props.parse(value);
}
