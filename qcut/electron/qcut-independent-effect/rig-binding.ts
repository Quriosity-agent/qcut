import { meshObjects, meshRecords, meshVector } from "./skinned-mesh.js";
import { rigClip, rigMotion, type RigController } from "./rig-animation.js";
import { sceneRig, type RigNode } from "./scene-rig.js";

function check(value: boolean): asserts value {
	if (!value) throw new RangeError("Invalid accessory binding.");
}

function asset({
	components,
	extension,
}: {
	components: Buffer;
	extension: string;
}) {
	return new RegExp("([a-zA-Z0-9_.-]+\\." + extension + ")").exec(
		components.toString("latin1")
	)?.[1];
}

function entities({ bytes }: { bytes: Buffer }) {
	const [root] = meshObjects({ bytes, limit: 2048, sparseIds: true });
	const fields = root.fields();
	const items = meshRecords({
		bytes: fields(0xdb763faa, 34),
		limit: 2048,
		type: 0xb0dae9a2,
	});
	const names = new Map<number, string>();
	const disabled = new Set<number>();
	const animations = new Map<number, string>();
	const meshes = new Map<number, { file: string; material: string }>();
	for (const row of items) {
		const name = meshVector({ bytes: row(0x7c9b0c46, 0), width: 1 }).toString(
			"utf8"
		);
		const components = row(0x9827a18b, 34);
		const id = components.readUInt32LE(12);
		check(components.readUInt32LE(8) === 32 && !names.has(id));
		names.set(id, name);
		if (row.has(0x2b96e41d) && !row(0x2b96e41d, 4).readUInt8())
			disabled.add(id);
		const clip = asset({ components, extension: "animaz" });
		if (clip) animations.set(id, clip);
		const file = asset({ components, extension: "mesh" });
		const material = asset({ components, extension: "material" });
		if (file && material && !file.startsWith("Quad_"))
			meshes.set(id, { file, material });
	}
	return { names, animations, meshes, disabled };
}

export function rigAncestor({
	nodes,
	key,
	roots,
}: {
	nodes: ReadonlyMap<number, RigNode>;
	key: number;
	roots: ReadonlySet<number>;
}) {
	let id: number | undefined = key;
	for (let depth = 0; id !== undefined && depth < 64; depth++) {
		if (roots.has(id)) return id;
		id = nodes.get(id)?.parent;
	}
	check(id === undefined);
}

export function animatedHierarchy({
	scene,
	clips,
}: {
	scene: Buffer;
	clips: ReadonlyMap<string, Buffer>;
}) {
	const nodes = sceneRig({ bytes: scene });
	const { names, animations, meshes, disabled } = entities({ bytes: scene });
	const indices = new Map<string, number>();
	const decoded = Array.from(clips, ([name, bytes], i) => {
		indices.set(name, i);
		return rigClip({ bytes });
	});
	const roots = new Set(animations.keys());
	const groups = new Map<number, Map<string, number>>();
	for (const [id, name] of names) {
		check(nodes.has(id));
		const root = rigAncestor({ nodes, key: id, roots });
		if (!root) continue;
		let namesInGroup = groups.get(root);
		if (!namesInGroup) {
			namesInGroup = new Map();
			groups.set(root, namesInGroup);
		}
		namesInGroup.set(name, id);
	}
	const controllers: RigController[] = [];
	for (const [root, filename] of animations) {
		const clip = indices.get(filename);
		const group = groups.get(root);
		check(clip !== undefined && !!group);
		const targets = Array.from(decoded[clip].tracks.keys(), (name) => {
			// Empty target names refer to the animator itself.
			const id = name ? group.get(name) : root;
			check(id !== undefined);
			return [name, id] as const;
		});
		controllers.push({ root, clip, targets });
	}
	function bone({ id, name }: { id: number; name: string }) {
		const root = rigAncestor({ nodes, key: id, roots });
		const result = root && groups.get(root)?.get(name);
		check(!!result);
		return result;
	}
	const advance = rigMotion({ nodes, controllers, clips: decoded });
	return { nodes, names, meshes, bone, controllers, advance, disabled };
}
export type AnimatedHierarchy = ReturnType<typeof animatedHierarchy>;
