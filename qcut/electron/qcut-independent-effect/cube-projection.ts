import { z } from "zod";
import { cubic } from "./seek-keyframes.js";

const scalar = z.number().finite();
const index = scalar.int().positive();
const triple = z.tuple([scalar, scalar, scalar]);
const zero = z.literal(0);
const fixed = <T extends z.ZodType<unknown>>({ value }: { value: T }) =>
	z.object({ a: zero, k: value });
const flat = fixed({ value: zero });
const origin = fixed({ value: z.tuple([zero, zero, zero]) });
const orientation = { ry: flat, rz: flat, or: origin };
const coordinates = fixed({ value: triple });
const vector = z.array(scalar).min(1).max(3);
const handle = z.object({ x: vector, y: vector });
const keys = z.object({
	a: z.literal(1),
	k: z
		.array(
			z.object({
				t: scalar,
				s: vector,
				i: handle.optional(),
				o: handle.optional(),
			})
		)
		.min(2)
		.max(256),
});
const camera = z.object({
	ty: z.literal(13),
	pe: fixed({ value: scalar.positive() }),
	ks: z.object({ ...orientation, rx: flat, p: coordinates, a: coordinates }),
});
const driver = z.object({
	ty: z.literal(3),
	ind: index,
	ks: z.object({
		...orientation,
		rx: keys,
		p: coordinates,
		a: origin,
		s: keys,
	}),
});
const panel = z.object({
	ty: zero,
	ind: index,
	parent: index,
	nm: z.string().regex(/^MainInput[0-3]$/),
	ks: z.object({
		...orientation,
		rx: fixed({ value: scalar }),
		p: origin,
		a: coordinates,
		s: coordinates,
	}),
});
const binding = z.object({
	type: z.literal("img"),
	asset_id: z.string().min(1),
	layers_id: z.tuple([z.tuple([z.string()])]),
});
const scene = z.object({
	slots: z.array(binding).length(4),
	w: scalar.positive(),
	h: scalar.positive(),
	fr: scalar.positive(),
	ip: scalar,
	op: scalar,
	adaptMode: z.literal("height"),
	timeAdaptMode: z.literal("loop"),
	layers: z.tuple([camera, driver, panel, panel, panel, panel]),
});

interface CubeCorner {
	x: number;
	y: number;
	depth: number;
}
// Coordinates use a top-left origin. Each camera-space depth is the perspective divisor.
export interface CubeFace {
	slot: number;
	depth: number;
	corners: [CubeCorner, CubeCorner, CubeCorner, CubeCorner];
}
interface CubeSample {
	seconds: number;
	speed?: number;
	width: number;
	height: number;
}
function track({
	channel,
	axis = 0,
}: {
	channel: z.infer<typeof keys>;
	axis?: number;
}) {
	const frames = channel.k.map(({ t, s, i, o }, j) => {
		if (axis >= s.length || (j > 0 && t <= channel.k[j - 1].t))
			throw new Error("Invalid cube key.");
		if (j === channel.k.length - 1) return { t, value: s[axis] };
		if (!i || !o || [i.x, i.y, o.x, o.y].some((v) => axis >= v.length))
			throw new Error("Missing cube easing handles.");
		const [x1, x2] = [o.x[axis], i.x[axis]];
		if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1)
			throw new Error("Invalid cube easing time.");
		return {
			t,
			value: s[axis],
			curve: { x1, x2, y1: o.y[axis], y2: i.y[axis] },
		};
	});
	return ({ frame }: { frame: number }) => {
		if (frame <= frames[0].t) return frames[0].value;
		const next = frames.findIndex((f) => f.t > frame);
		if (next < 0) return frames[frames.length - 1].value;
		const { t, value, curve } = frames[next - 1];
		if (!curve) throw new Error("Missing cube segment.");
		const progress = (frame - t) / (frames[next].t - t);
		let lo = 0,
			hi = 1;
		for (let pass = 0; pass < 24; pass++) {
			const u = (lo + hi) / 2;
			if (cubic({ a: 0, b: curve.x1, c: curve.x2, d: 1, t: u }) > progress)
				hi = u;
			else lo = u;
		}
		return (
			value +
			(frames[next].value - value) *
				cubic({ a: 0, b: curve.y1, c: curve.y2, d: 1, t: (lo + hi) / 2 })
		);
	};
}

// The host fits each face and the composition to the canvas width together.
// Horizontal distances therefore cancel after normalization, while vertical
// distances and the camera zoom stay in composition-height units.
export function createCubeProjection({ data }: { data: unknown }) {
	const {
		w,
		h,
		fr,
		ip,
		op,
		slots: bindings,
		layers: [view, rig, ...faces],
	} = scene.parse(data);
	const [x, y, z] = view.ks.p.k;
	const [centerX, centerY, centerZ] = rig.ks.p.k;
	const focal = view.pe.k;
	const depthOffset = centerZ - z;
	if (
		op <= ip + 1 ||
		x !== w / 2 ||
		y !== h / 2 ||
		centerX !== x ||
		centerY !== y ||
		view.ks.a.k[0] !== x ||
		view.ks.a.k[1] !== y ||
		view.ks.a.k[2] <= z
	)
		throw new Error("Unsupported cube camera.");
	// The host numbers textures by slot order. MainInput labels can be permuted.
	const slots = faces.map((face) =>
		bindings.findIndex((entry) => entry.layers_id[0][0] === `r.${face.ind}.1`)
	);
	if (
		slots.includes(-1) ||
		new Set(bindings.map((entry) => entry.asset_id)).size !== 4 ||
		new Set(faces.map((face) => face.nm)).size !== 4 ||
		new Set(slots).size !== 4 ||
		new Set([rig, ...faces].map((layer) => layer.ind)).size !== 5 ||
		faces.some(
			(f) => f.parent !== rig.ind || f.ks.a.k[0] !== x || f.ks.a.k[1] !== y
		)
	)
		throw new Error("Invalid cube layer hierarchy.");
	const rotation = track({ channel: rig.ks.rx });
	const sx = track({ channel: rig.ks.s });
	const sy = track({ channel: rig.ks.s, axis: 1 });
	const sz = track({ channel: rig.ks.s, axis: 2 });
	return ({ seconds, speed = 1, width, height }: CubeSample): CubeFace[] => {
		if (
			!Number.isSafeInteger(width) ||
			!Number.isSafeInteger(height) ||
			width <= 0 ||
			height <= 0 ||
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			!Number.isFinite(speed) ||
			speed <= 0
		)
			throw new RangeError("Invalid cube sample.");
		// The final authored tick is the next loop origin. Sample subframes before interpolation.
		const frame =
			ip + (((Math.round(seconds * 1e6) / 1e6) * speed * fr) % (op - ip - 1));
		if (!Number.isFinite(frame)) throw new RangeError("Invalid cube frame.");
		const angle = rotation({ frame });
		const scaleX = sx({ frame }) / 100,
			scaleY = sy({ frame }) / 100,
			scaleZ = sz({ frame }) / 100;
		return faces
			.map(({ ks }, i): CubeFace => {
				const radians = ((angle + ks.rx.k) * Math.PI) / 180;
				const sin = Math.sin(radians),
					cos = Math.cos(radians);
				const [faceX, faceY, faceZ] = ks.s.k;
				const offset = (-ks.a.k[2] * faceZ) / 100;
				const depth = depthOffset + offset * cos * scaleZ;
				function corner({ u, v }: { u: number; v: number }): CubeCorner {
					const localY = (v * h * faceY) / 100;
					const distance = depth + localY * sin * scaleZ;
					if (!Number.isFinite(distance) || distance <= 0)
						throw new RangeError("Cube face crosses camera.");
					const perspective = focal / distance;
					const screenX = 0.5 + ((u * faceX) / 100) * scaleX * perspective;
					const screenY =
						0.5 + ((localY * cos - offset * sin) * scaleY * perspective) / h;
					if (!Number.isFinite(screenX) || !Number.isFinite(screenY))
						throw new RangeError("Invalid cube projection.");
					return { x: screenX, y: screenY, depth: distance };
				}
				return {
					slot: slots[i],
					depth,
					corners: [
						corner({ u: -0.5, v: -0.5 }),
						corner({ u: 0.5, v: -0.5 }),
						corner({ u: 0.5, v: 0.5 }),
						corner({ u: -0.5, v: 0.5 }),
					],
				};
			})
			.sort((a, b) => b.depth - a.depth);
	};
}
