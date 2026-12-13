/**
 * 3D LUT cubes that several clips share, kept once and named by content.
 *
 * A catalogue filter's cube is the same for every clip it is put on, and it
 * is heavy: a 64³ cube is 786,432 numbers, about 15 MB as JSON. A filter
 * effect therefore holds `{ sharedCubeId }` where the cube would be, and the
 * cube itself is kept once: in the editor's cube store, in the project's
 * storage, and in the `sharedCubes` table of a timeline export.
 *
 * A cube written in place still works everywhere a reference does; the
 * editor replaces it with a reference when it takes it in. Shared by the
 * renderer and the CLI so both name a cube the same way.
 */

import {
	type CubeLut,
	readCubeLut,
	withCubeLutDomain,
} from "./color-cube-lut.js";

/** What stands where a shared cube would be. */
export interface SharedCubeRef {
	sharedCubeId: string;
}

/** Cubes by their id, as a timeline export and a manifest carry them. */
export type SharedCubeTable = Record<string, CubeLut>;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSharedCubeRef(value: unknown): value is SharedCubeRef {
	return (
		isRecord(value) &&
		typeof value.sharedCubeId === "string" &&
		value.sharedCubeId.length > 0 &&
		value.values === undefined
	);
}

/**
 * The cube `value` holds, with its domain filled in, or undefined when it is
 * not a cube a renderer could use (such a value is left where it is, for
 * the check that reports it).
 */
export function readShareableCube(value: unknown): CubeLut | undefined {
	if (!isRecord(value) || !Array.isArray(value.values)) return;
	try {
		readCubeLut({ value, path: "cube" });
	} catch {
		return;
	}
	return withCubeLutDomain(value) as unknown as CubeLut;
}

const scratch = new Float64Array(1);
const scratchWords = new Uint32Array(scratch.buffer);

function rotateLeft(value: number, bits: number): number {
	return (value << bits) | (value >>> (32 - bits));
}

/** One MurmurHash3 round: folds a 32-bit word into the running hash. */
function mix(hash: number, word: number): number {
	let block = Math.imul(word, 0xcc9e2d51);
	block = rotateLeft(block, 15);
	block = Math.imul(block, 0x1b873593);
	const mixed = rotateLeft(hash ^ block, 13);
	return (Math.imul(mixed, 5) + 0xe6546b64) | 0;
}

function finish(hash: number, length: number): string {
	let value = hash ^ length;
	value ^= value >>> 16;
	value = Math.imul(value, 0x85ebca6b);
	value ^= value >>> 13;
	value = Math.imul(value, 0xc2b2ae35);
	value ^= value >>> 16;
	return (value >>> 0).toString(16).padStart(8, "0");
}

/**
 * A cube's id: its size and a 64-bit hash of its domain and values, read
 * as the doubles they are (JSON keeps a double exactly, so a cube names
 * itself the same before and after a save). An id is a name, not proof:
 * whoever stores a cube under it compares the values too (`sameCubeLut`).
 */
export function sharedCubeId({ cube }: { cube: CubeLut }): string {
	let first = 0x9747b28c;
	let second = 0x3c6ef372;
	const fold = (value: number) => {
		// Adding 0 turns -0 into 0, which is how JSON writes it.
		scratch[0] = value + 0;
		first = mix(mix(first, scratchWords[0]), scratchWords[1]);
		second = mix(mix(second, scratchWords[1]), scratchWords[0]);
	};
	const complete = withCubeLutDomain(cube);
	for (const value of complete.domainMin) fold(value);
	for (const value of complete.domainMax) fold(value);
	const { values } = cube;
	for (let index = 0; index < values.length; index += 1) fold(values[index]);
	const length = values.length + 6;
	return `cube${cube.size}-${finish(first, length)}${finish(second, length)}`;
}

/** Whether two cubes hold the same size, domain and values. */
export function sameCubeLut(left: CubeLut, right: CubeLut): boolean {
	if (left === right) return true;
	if (left.size !== right.size || left.values.length !== right.values.length) {
		return false;
	}
	const a = withCubeLutDomain(left);
	const b = withCubeLutDomain(right);
	for (let axis = 0; axis < 3; axis += 1) {
		if (
			a.domainMin[axis] !== b.domainMin[axis] ||
			a.domainMax[axis] !== b.domainMax[axis]
		) {
			return false;
		}
	}
	for (let index = 0; index < left.values.length; index += 1) {
		if (left.values[index] !== right.values[index]) return false;
	}
	return true;
}

/**
 * `color` (one effect's `lut` / `multiPass`) with every cube slot passed
 * through `map`: the LUT's cube, its skin cube, and each LUT pass's cube.
 * Returns `color` itself when `map` changes nothing; otherwise only the
 * objects on the way to a changed slot are copied.
 */
function mapColorCubes({
	color,
	map,
}: {
	color: unknown;
	map: (slot: unknown) => unknown;
}): unknown {
	if (!isRecord(color)) return color;
	let next = color;
	const lut = color.lut;
	if (isRecord(lut)) {
		let nextLut = lut;
		if (lut.cube !== undefined && lut.cube !== null) {
			const cube = map(lut.cube);
			if (cube !== lut.cube) nextLut = { ...nextLut, cube };
		}
		const dual = lut.dual;
		if (isRecord(dual) && dual.skinCube !== undefined) {
			const skinCube = map(dual.skinCube);
			if (skinCube !== dual.skinCube) {
				nextLut = { ...nextLut, dual: { ...dual, skinCube } };
			}
		}
		if (nextLut !== lut) next = { ...next, lut: nextLut };
	}
	const multiPass = color.multiPass;
	if (isRecord(multiPass) && Array.isArray(multiPass.passes)) {
		let changed = false;
		const passes = multiPass.passes.map((pass: unknown) => {
			if (!isRecord(pass) || pass.kind !== "lut") return pass;
			const cube = map(pass.cube);
			if (cube === pass.cube) return pass;
			changed = true;
			return { ...pass, cube };
		});
		if (changed) next = { ...next, multiPass: { ...multiPass, passes } };
	}
	return next;
}

/** A filter stack with every cube slot of every effect passed through `map`. */
export function mapFilterStackCubes({
	stack,
	map,
}: {
	stack: unknown;
	map: (slot: unknown) => unknown;
}): unknown {
	if (!isRecord(stack) || !Array.isArray(stack.effects)) return stack;
	let changed = false;
	const effects = stack.effects.map((effect: unknown) => {
		if (!isRecord(effect)) return effect;
		const color = mapColorCubes({ color: effect.color, map });
		if (color === effect.color) return effect;
		changed = true;
		return { ...effect, color };
	});
	return changed ? { ...stack, effects } : stack;
}

/** Where a holder keeps further holders: lists first, then single ones. */
const HOLDER_LISTS = ["tracks", "elements", "updates"] as const;

/**
 * Whatever carries filter stacks, with each stack's cube slots passed
 * through `map`: a clip (`filterStack`, and the clips of a compound clip),
 * an update (`changes.filterStack`), a track (`elements`), a timeline or a
 * manifest (`tracks`, `elements`, `updates`), or a list of those. Returns
 * `holder` itself when nothing changed.
 */
export function mapSharedCubeSlots<T>({
	holder,
	map,
}: {
	holder: T;
	map: (slot: unknown) => unknown;
}): T {
	if (Array.isArray(holder)) {
		let changed = false;
		const items = holder.map((item: unknown) => {
			const next = mapSharedCubeSlots({ holder: item, map });
			if (next !== item) changed = true;
			return next;
		});
		return (changed ? items : holder) as T;
	}
	if (!isRecord(holder)) return holder;
	let next: JsonRecord = holder;
	if (holder.filterStack !== undefined) {
		const filterStack = mapFilterStackCubes({ stack: holder.filterStack, map });
		if (filterStack !== holder.filterStack) next = { ...next, filterStack };
	}
	if (isRecord(holder.changes)) {
		const changes = mapSharedCubeSlots({ holder: holder.changes, map });
		if (changes !== holder.changes) next = { ...next, changes };
	}
	for (const key of HOLDER_LISTS) {
		const list = holder[key];
		if (!Array.isArray(list)) continue;
		const mapped = mapSharedCubeSlots({ holder: list, map });
		if (mapped !== list) next = { ...next, [key]: mapped };
	}
	const compound = holder.compound;
	if (isRecord(compound) && Array.isArray(compound.clips)) {
		let changed = false;
		const clips = compound.clips.map((clip: unknown) => {
			if (!isRecord(clip)) return clip;
			const element = mapSharedCubeSlots({ holder: clip.element, map });
			if (element === clip.element) return clip;
			changed = true;
			return { ...clip, element };
		});
		if (changed) next = { ...next, compound: { ...compound, clips } };
	}
	return next as T;
}

/**
 * `holder` with every cube written in place replaced by a reference.
 * `intern` keeps the cube and answers its id, or undefined to leave that
 * cube where it is.
 */
export function referToSharedCubes<T>({
	holder,
	intern,
}: {
	holder: T;
	intern: (cube: CubeLut) => string | undefined;
}): T {
	return mapSharedCubeSlots({
		holder,
		map: (slot) => {
			if (isSharedCubeRef(slot)) return slot;
			const cube = readShareableCube(slot);
			if (!cube) return slot;
			const sharedCubeId = intern(cube);
			return sharedCubeId ? { sharedCubeId } : slot;
		},
	});
}

/** The ids of the shared cubes `holder` refers to. */
export function sharedCubeIdsOf({ holder }: { holder: unknown }): Set<string> {
	const ids = new Set<string>();
	mapSharedCubeSlots({
		holder,
		map: (slot) => {
			if (isSharedCubeRef(slot)) ids.add(slot.sharedCubeId);
			return slot;
		},
	});
	return ids;
}

/**
 * Keeps `cube` in `table` under its content id and answers the id. A cube
 * that would take the id of a different cube already there is not shared
 * (undefined), so it stays written in place.
 */
export function internIntoTable({
	table,
	cube,
}: {
	table: SharedCubeTable;
	cube: CubeLut;
}): string | undefined {
	const id = sharedCubeId({ cube });
	const held = table[id];
	if (!held) {
		table[id] = cube;
		return id;
	}
	return sameCubeLut(held, cube) ? id : undefined;
}

/** About how many characters a cube takes as JSON. */
function cubeJsonSize(cube: CubeLut): number {
	return cube.values.length * 19;
}

/**
 * The start of `items` that one editor request can carry, ready to send.
 *
 * The editor takes a reference to a cube it holds, or to one the same
 * request writes in place. So each cube of `table` that this run has not
 * sent yet (`sent`) is written in place where it is first referred to, and
 * stays a reference everywhere else. A request stops before the item that
 * would take its cubes past `maxCubeBytes`, but always carries one item.
 */
export function takeRequestItems<T>({
	items,
	table,
	sent,
	maxItems,
	maxCubeBytes,
}: {
	items: readonly T[];
	table: SharedCubeTable;
	/** Ids this run already sent; the ones sent here are added. */
	sent: Set<string>;
	maxItems: number;
	maxCubeBytes: number;
}): { count: number; body: T[] } {
	const body: T[] = [];
	let cubeBytes = 0;
	for (const item of items.slice(0, Math.max(1, maxItems))) {
		const fresh = [...sharedCubeIdsOf({ holder: item })].filter(
			(id) => !sent.has(id) && table[id] !== undefined
		);
		const itemBytes = fresh.reduce(
			(sum, id) => sum + cubeJsonSize(table[id]),
			0
		);
		// An item that brings no new cube always fits.
		if (
			body.length > 0 &&
			itemBytes > 0 &&
			cubeBytes + itemBytes > maxCubeBytes
		) {
			break;
		}
		cubeBytes += itemBytes;
		const pending = new Set(fresh);
		body.push(
			mapSharedCubeSlots({
				holder: item,
				map: (slot) => {
					if (!isSharedCubeRef(slot) || !pending.has(slot.sharedCubeId)) {
						return slot;
					}
					pending.delete(slot.sharedCubeId);
					sent.add(slot.sharedCubeId);
					return table[slot.sharedCubeId];
				},
			})
		);
	}
	return { count: body.length, body };
}
