import { luaShufflePositions } from "./lua-random.js";
import { rigAncestor, type AnimatedHierarchy } from "./rig-binding.js";
import type { HeadProfile } from "./head-rig.js";
import type { DrawPart } from "./rig-batch.js";

function required<T>(v: T | undefined): T {
	if (v === undefined) throw new RangeError("Invalid accessory arrangement.");
	return v;
}

export function staggeredSettings({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	const [x = 0.5, y = 0.5, size = 0, filter = 0.25, speed = 0.3, amount = 0.5] =
		values;
	return {
		x: 6 * x - 3,
		y: 18 * y - 9,
		size: 1 + size,
		filter,
		speed: 0.5 + 1.5 * speed,
		amount: Math.max(1, Math.min(6, Math.ceil(amount * 6))),
	};
}

export function staggeredArrangement({
	profile,
	hierarchy,
	settings,
	part,
}: {
	profile: HeadProfile;
	hierarchy: AnimatedHierarchy;
	settings: ReturnType<typeof staggeredSettings>;
	part: ({ node }: { node: number }) => DrawPart;
}) {
	const { nodes, names, disabled, controllers } = hierarchy;
	const order = luaShufflePositions({ length: controllers.length });
	const [layout] = required(
		Array.from(names).find(
			([id, name]) =>
				name === String(settings.amount) &&
				nodes.get(id)?.parent === profile.anchor
		)
	);
	const [anchor] = required(
		Array.from(nodes).find(([, node]) => node.parent === layout)
	);
	const roots = new Set([anchor]);
	const delays = new Map<number, number>();
	// The shuffled animator list spans every arrangement, including hidden groups.
	const offsets = order.map((slot, i) => {
		const group = required(nodes.get(controllers[i].root)?.parent);
		if (disabled.has(group) || nodes.get(group)?.parent !== anchor)
			return Infinity;
		const { position } = required(nodes.get(group));
		position[0] += position[0] < 0 ? -settings.x : settings.x;
		const delay = (slot % 10) * 0.05;
		delays.set(group, delay);
		return delay;
	});
	const starts = new Set(delays.keys());
	const parts = profile.nodes.flatMap((node) => {
		if (!rigAncestor({ nodes, key: node, roots })) return [];
		const group = rigAncestor({ nodes, key: node, roots: starts });
		if (!group && nodes.get(node)?.parent !== anchor) return [];
		return [{ ...part({ node }), start: group ? delays.get(group) : 0 }];
	});
	if (parts.length !== delays.size + 1 || parts[0]?.color !== -1)
		throw new RangeError("Invalid arrangement depth mask.");
	return { parts, anchor, offsets };
}
export function arrangementCamera({
	camera,
	y,
	size,
}: {
	camera: readonly number[];
	y: number;
	size: number;
}) {
	// World scaling is about the scene origin, 40 units in front of the camera.
	const transformed = camera.map((x) => x * size);
	transformed[10] += y;
	transformed[11] += 40 * (size - 1);
	return transformed;
}
