import { z } from "zod";
import { cubic } from "./seek-keyframes.js";

const scalar = z.number().finite();
const vector = z.union([scalar.transform((n) => [n]), z.array(scalar).min(1)]);
const handle = z.object({ x: vector, y: vector });
const keys = z
	.array(
		z.object({
			t: scalar,
			s: vector,
			i: handle.optional(),
			o: handle.optional(),
			h: scalar.optional(),
		})
	)
	.min(1);
const property = z.object({ k: z.union([vector, keys]) });
type Value = z.infer<typeof property>;
const layer = z.object({
	ind: scalar,
	ip: scalar,
	op: scalar,
	parent: scalar.optional(),
	refId: z.string().optional(),
	tp: scalar.optional(),
	ks: z.object({
		a: property,
		p: property,
		s: property,
		o: property,
		r: property,
	}),
	ef: z
		.array(
			z.object({ ef: z.array(z.object({ nm: z.string(), v: z.unknown() })) })
		)
		.optional(),
});
export type FlatLayer = z.infer<typeof layer>;
export const flatTemplate = z.object({
	w: scalar.positive(),
	h: scalar.positive(),
	op: scalar.positive(),
	fr: scalar.positive(),
	layers: z.array(layer),
	slots: z.array(z.object({ asset_id: z.string() })),
	assets: z.array(
		z.object({
			id: z.string(),
			p: z.string().optional(),
			layers: z.array(layer).optional(),
		})
	),
});

export function option({ layer, name }: { layer: FlatLayer; name: string }) {
	const field = layer.ef?.[0]?.ef.find((e) => e.nm === name);
	return property.parse(field?.v);
}

export function sample({ value, frame }: { value: Value; frame: number }) {
	const { k } = value;
	if (typeof k[0] === "number") return k as number[];
	const list = k as z.infer<typeof keys>;
	const j = list.findIndex((p) => p.t > frame);
	if (j === 0) return list[0].s;
	if (j < 0) return list[list.length - 1].s;
	const { t, s, o, i, h } = list[j - 1];
	if (h === 1) return s;
	const end = list[j];
	const f = (frame - t) / (end.t - t);
	return s.map((v, d) => {
		const delta = end.s[d] - v;
		if (!delta || f === 0) return v;
		if (!o || !i) return v + delta * f;
		let lo = 0,
			hi = 1;
		for (let step = 0; step < 24; step++) {
			const t = (lo + hi) / 2;
			if (
				cubic({ a: 0, b: o.x[d] ?? o.x[0], c: i.x[d] ?? i.x[0], d: 1, t }) < f
			)
				lo = t;
			else hi = t;
		}
		return (
			v +
			delta *
				cubic({
					a: 0,
					b: o.y[d] ?? o.y[0],
					c: i.y[d] ?? i.y[0],
					d: 1,
					t: (lo + hi) / 2,
				})
		);
	});
}

interface Affine {
	a: number;
	b: number;
	c: number;
	d: number;
	x: number;
	y: number;
	opacity: number;
}
export function transform({
	layer,
	frame,
	layers,
	dx = 0,
	dy = 0,
}: {
	layer: FlatLayer;
	frame: number;
	layers: FlatLayer[];
	dx?: number;
	dy?: number;
}): Affine {
	const { ks } = layer;
	const [sx, sy] = sample({ value: ks.s, frame });
	const theta = (sample({ value: ks.r, frame })[0] * Math.PI) / 180;
	const cos = Math.cos(theta) / 100,
		sin = Math.sin(theta) / 100;
	const [x, y] = sample({ value: ks.p, frame });
	const [ax, ay] = sample({ value: ks.a, frame });
	const opacity = sample({ value: ks.o, frame })[0] / 100;
	const a = sx * cos,
		b = sx * sin,
		c = -sy * sin,
		d = sy * cos;
	const tx = x - a * (ax + dx) - c * (ay + dy),
		ty = y - b * (ax + dx) - d * (ay + dy);
	if (layer.parent == null)
		return { a, b, c, d, x: tx + dx, y: ty + dy, opacity };
	const parent = layers.find((l) => l.ind === layer.parent);
	if (!parent || parent.parent != null)
		throw new Error("Expected one flat parent.");
	const p = transform({ layer: parent, frame, layers });
	return {
		a: p.a * a + p.c * b,
		b: p.b * a + p.d * b,
		c: p.a * c + p.c * d,
		d: p.b * c + p.d * d,
		x: p.x + p.a * tx + p.c * ty + dx,
		y: p.y + p.b * tx + p.d * ty + dy,
		opacity,
	};
}
