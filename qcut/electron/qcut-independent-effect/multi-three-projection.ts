import {
	poseChannels,
	sampleThree,
	readChannel,
	type ThreeScene,
} from "./multi-three-data.js";
export interface Size {
	width: number;
	height: number;
}
type Point = [number, number, number];
type Transform = (p: Point) => Point;
const identity: Transform = (v) => v;
function rotate({ angles: [a, b, c] }: { angles: number[] }): Transform {
	const [sx, sy, sz] = [a, b, c].map((v) => Math.sin((v * Math.PI) / 180));
	const [cx, cy, cz] = [a, b, c].map((v) => Math.cos((v * Math.PI) / 180));
	return ([x, y, z]) => {
		const h = cz * x - sz * y,
			v = sz * x + cz * y,
			k = cy * z - sy * h;
		return [cy * h + sy * z, cx * v - sx * k, sx * v + cx * k];
	};
}
function transform({
	ks,
	frame,
	parent,
	offset,
	anchor,
}: {
	ks: ReturnType<typeof poseChannels>;
	frame: number;
	parent: Transform;
	offset: number[];
	anchor: number[];
}): Transform {
	const { p, rx, ry, rz, or, s } = ks;
	const pos =
		"s" in p
			? [p.x, p.y, p.z].map((property) => sampleThree({ property, frame }))
			: [0, 1, 2].map((axis) => sampleThree({ property: p, frame, axis }));
	const rotation = rotate({
		angles: [rx, ry, rz].map((property) => sampleThree({ property, frame })),
	});
	const orientation = rotate({
		angles: [0, 1, 2].map((axis) =>
			sampleThree({ property: or, frame, axis, angle: true })
		),
	});
	const scale = [0, 1, 2].map((axis) =>
		s ? sampleThree({ property: s, frame, axis }) / 100 : 1
	);
	return (v) => {
		// Layer XYZ rotation precedes orientation in the parent coordinate system.
		const [x, y, z] = orientation(
			rotation([
				(v[0] - anchor[0]) * scale[0],
				(v[1] - anchor[1]) * scale[1],
				(v[2] - anchor[2]) * scale[2],
			])
		);
		return parent([x + pos[0] + offset[0], y + pos[1] + offset[1], z + pos[2]]);
	};
}
export function compositionSize({
	scene,
	width,
	height,
}: { scene: ThreeScene } & Size) {
	const { adaptMode, w, h } = scene;
	const ratio = width / height;
	const keepWidth =
		adaptMode === "width" ||
		(adaptMode === "min" && ratio < 1) ||
		(adaptMode === "max" && ratio >= 1);
	const size = keepWidth
		? { width: w, height: Math.round(w / ratio) }
		: { width: Math.round(h * ratio), height: h };
	if (
		Math.max(size.width, size.height) > 4096 ||
		Math.min(size.width, size.height) < 1
	)
		throw new RangeError("Unsupported composition aspect ratio.");
	return size;
}
export function threeProjection({
	scene,
	canvas,
	sphere,
	cards,
}: {
	scene: ThreeScene;
	canvas: Size;
	sphere: boolean;
	cards: boolean;
}) {
	const offset = [(canvas.width - scene.w) / 2, (canvas.height - scene.h) / 2];
	const camera = scene.layers.find((l) => l.ty === 13);
	if (!camera?.pe) throw new Error("Missing composition camera.");
	const focal = camera.pe.k;
	const view = poseChannels({ value: camera.ks }).p;
	if (
		"s" in view ||
		view.a !== 0 ||
		!Array.isArray(view.k) ||
		view.k.length !== 3
	)
		throw new Error("Unsupported moving camera.");
	const [x, y, z] = view.k;
	const origin = [x + offset[0], y + offset[1], z];
	const dimensions = scene.slots.map(({ asset_id }, slot) => {
		const asset = scene.assets.find((a) => a.id === asset_id);
		if (!asset) throw new Error("Missing composition image.");
		return sphere && slot !== 0 ? { width: asset.w, height: asset.h } : canvas;
	});
	// Adjustment layers break the depth sort into independent ordered stacks.
	const groups = new Map<number, number>();
	let group = 0;
	for (const l of scene.layers) {
		if (l.ty === 12) group++;
		groups.set(l.ind, cards ? group : 0);
	}
	const nodes = scene.layers
		.filter((l) => l.ddd === 1 && [0, 2, 3].includes(l.ty))
		.map((l) => {
			const ks = poseChannels({ value: l.ks });
			const asset = scene.assets.find((a) => a.id === l.refId);
			const image = asset?.layers?.find((b) => b.refId)?.refId ?? l.refId;
			const slot = scene.slots.findIndex((s) => s.asset_id === image);
			if (slot < 0 && l.ty !== 3) throw new Error("Unbound composition panel.");
			const dim = dimensions[slot];
			const anchor = [...(ks.a?.k ?? [0, 0, 0])];
			if (dim === canvas) {
				if (anchor[0] === scene.w / 2) anchor[0] += offset[0];
				if (anchor[1] === scene.h / 2) anchor[1] += offset[1];
			}
			const radius = l.ef?.[0]?.ef.find((e) => e.nm === "radius");
			return {
				l,
				ks,
				slot,
				anchor,
				dim,
				radius: radius ? readChannel({ value: radius.v }) : undefined,
			};
		});
	const seen = new Set<number>();
	for (const { l } of nodes) {
		if (l.parent && !seen.has(l.parent))
			throw new Error("Invalid composition parent.");
		seen.add(l.ind);
	}
	const count = nodes.filter((n) => n.slot >= 0).length;
	if (!count || count > 32) throw new Error("Invalid composition panel count.");
	const sample = ({ frame }: { frame: number }) => {
		const transforms = new Map<number, Transform>();
		const planes = [];
		for (const { l, ks, slot, dim, anchor, radius } of nodes) {
			const parent = l.parent ? transforms.get(l.parent) : identity;
			if (!parent) throw new Error("Invalid composition hierarchy.");
			const world = transform({
				ks,
				frame,
				parent,
				offset: l.parent ? [0, 0] : offset,
				anchor,
			});
			transforms.set(l.ind, world);
			if (!dim || frame < l.ip || frame >= l.op) continue;
			const top = world([0, 0, 0]),
				right = world([dim.width, 0, 0]),
				bottom = world([0, dim.height, 0]);
			const u = right.map((a, i) => a - top[i]);
			const v = bottom.map((a, i) => a - top[i]);
			const depth = top[2] + (u[2] + v[2]) / 2;
			const rounding = radius
				? (sampleThree({ property: radius, frame }) *
						Math.min(dim.width, dim.height)) /
					512
				: 0;
			planes.push({
				group: groups.get(l.ind) ?? 0,
				slot,
				top,
				u,
				v,
				depth,
				rounding,
			});
		}
		planes.sort((a, b) => b.group - a.group || b.depth - a.depth);
		return planes;
	};
	return { sample, count, origin, focal, dimensions };
}
