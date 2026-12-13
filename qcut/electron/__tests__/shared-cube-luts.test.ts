/**
 * Shared 3D LUT cubes: a filter effect refers to its cube, which is kept
 * and sent once however many clips use the filter.
 */
import { describe, expect, it } from "vitest";
import type { CubeLut } from "../types/color-cube-lut.js";
import {
	type SharedCubeTable,
	internIntoTable,
	isSharedCubeRef,
	mapSharedCubeSlots,
	readShareableCube,
	referToSharedCubes,
	sameCubeLut,
	sharedCubeId,
	sharedCubeIdsOf,
	takeRequestItems,
} from "../types/shared-cube-luts.js";

/** A cube whose values depend on `seed`, in .cube order. */
function cube({ size, seed = 0 }: { size: number; seed?: number }): CubeLut {
	const values: number[] = [];
	for (let index = 0; index < size ** 3 * 3; index += 1) {
		values.push(Math.fround(((index * 31 + seed * 7) % 255) / 255));
	}
	return { size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

function lutEffect({ id, lut }: { id: string; lut: unknown }) {
	return {
		id,
		enabled: true,
		resourceId: "111",
		version: "cafe0123",
		intensity: 55,
		implementation: "single-lut",
		fidelity: "lut",
		color: { lut: { enabled: true, intensity: 55, cube: lut } },
	};
}

function multiPassEffect({ id, lut }: { id: string; lut: unknown }) {
	return {
		id,
		enabled: true,
		resourceId: "222",
		version: "cafe0123",
		intensity: 55,
		implementation: "shader",
		fidelity: "native-local",
		color: {
			multiPass: {
				enabled: true,
				intensity: 55,
				passes: [
					{ kind: "bloom", threshold: 0.86, radius: 13, amount: 70 },
					{ kind: "lut", cube: lut, intensity: 80 },
				],
			},
		},
	};
}

function tableIntern(table: SharedCubeTable) {
	return (value: CubeLut) => internIntoTable({ table, cube: value });
}

describe("a shared cube's id", () => {
	it("names a cube by its content and survives a JSON round trip", () => {
		const first = cube({ size: 4, seed: 1 });
		const id = sharedCubeId({ cube: first });
		expect(id).toMatch(/^cube4-[0-9a-f]{16}$/);
		expect(sharedCubeId({ cube: JSON.parse(JSON.stringify(first)) })).toBe(id);
		expect(sharedCubeId({ cube: cube({ size: 4, seed: 2 }) })).not.toBe(id);
	});

	it("reads a missing domain as 0..1 and -0 as 0, as JSON writes them", () => {
		const whole = cube({ size: 2 });
		const { domainMin: _min, domainMax: _max, ...bare } = whole;
		expect(sharedCubeId({ cube: bare as CubeLut })).toBe(
			sharedCubeId({ cube: whole })
		);
		const negativeZero = { ...whole, values: [-0, ...whole.values.slice(1)] };
		const zero = { ...whole, values: [0, ...whole.values.slice(1)] };
		expect(sharedCubeId({ cube: negativeZero })).toBe(
			sharedCubeId({ cube: zero })
		);
		expect(sameCubeLut(negativeZero, zero)).toBe(true);
	});

	it("tells cubes apart that differ in one value or in their domain", () => {
		const base = cube({ size: 3 });
		const changed = { ...base, values: [...base.values] };
		changed.values[40] += 1 / 1024;
		expect(sharedCubeId({ cube: changed })).not.toBe(
			sharedCubeId({ cube: base })
		);
		expect(sameCubeLut(base, changed)).toBe(false);
		const wider: CubeLut = { ...base, domainMax: [2, 2, 2] };
		expect(sharedCubeId({ cube: wider })).not.toBe(
			sharedCubeId({ cube: base })
		);
		expect(sameCubeLut(base, wider)).toBe(false);
	});
});

describe("referring to shared cubes", () => {
	it("replaces the cube of a LUT, a skin LUT and a LUT pass, leaving the rest", () => {
		const main = cube({ size: 3, seed: 1 });
		const skin = cube({ size: 3, seed: 2 });
		const table: SharedCubeTable = {};
		const stack = {
			enabled: true,
			effects: [
				{
					...lutEffect({ id: "a", lut: main }),
					color: {
						lut: {
							enabled: true,
							cube: main,
							dual: { skinCube: skin, maskKind: "skin-tone-v1" },
						},
					},
				},
				multiPassEffect({ id: "b", lut: main }),
			],
		};
		const shared = referToSharedCubes({
			holder: { filterStack: stack },
			intern: tableIntern(table),
		}).filterStack;
		const mainId = sharedCubeId({ cube: main });
		const skinId = sharedCubeId({ cube: skin });
		expect(shared.effects[0].color.lut).toEqual({
			enabled: true,
			cube: { sharedCubeId: mainId },
			dual: { skinCube: { sharedCubeId: skinId }, maskKind: "skin-tone-v1" },
		});
		expect(
			(shared.effects[1].color as ReturnType<typeof multiPassEffect>["color"])
				.multiPass.passes
		).toEqual([
			{ kind: "bloom", threshold: 0.86, radius: 13, amount: 70 },
			{ kind: "lut", cube: { sharedCubeId: mainId }, intensity: 80 },
		]);
		expect(Object.keys(table).sort()).toEqual([mainId, skinId].sort());
		expect(table[mainId]).toBe(main);
		// The caller's stack still holds its cubes.
		expect(stack.effects[0].color.lut.cube).toBe(main);
	});

	it("returns the same object when there is nothing to share", () => {
		const holder = {
			filterStack: {
				enabled: true,
				effects: [lutEffect({ id: "a", lut: { sharedCubeId: "cube4-x" } })],
			},
		};
		expect(referToSharedCubes({ holder, intern: () => "unused" })).toBe(holder);
		// Not a cube a renderer could use: left for the check that reports it.
		const broken = {
			filterStack: {
				enabled: true,
				effects: [lutEffect({ id: "a", lut: { size: 2, values: [0, 1] } })],
			},
		};
		expect(referToSharedCubes({ holder: broken, intern: () => "unused" })).toBe(
			broken
		);
		expect(readShareableCube({ size: 2, values: [0, 1] })).toBeUndefined();
	});

	it("leaves a cube in place when its id belongs to a different cube", () => {
		const held = cube({ size: 2, seed: 1 });
		const other = cube({ size: 2, seed: 2 });
		const table: SharedCubeTable = { [sharedCubeId({ cube: other })]: held };
		expect(internIntoTable({ table, cube: other })).toBeUndefined();
		const holder = {
			filterStack: {
				enabled: true,
				effects: [lutEffect({ id: "a", lut: other })],
			},
		};
		expect(referToSharedCubes({ holder, intern: tableIntern(table) })).toBe(
			holder
		);
	});

	it("walks tracks, compound clips, updates and manifests", () => {
		const shared = cube({ size: 2 });
		const id = sharedCubeId({ cube: shared });
		const stack = () => ({
			enabled: true,
			effects: [lutEffect({ id: "a", lut: shared })],
		});
		const timeline = {
			tracks: [
				{
					elements: [
						{ id: "clip", filterStack: stack() },
						{
							id: "compound",
							compound: { clips: [{ element: { filterStack: stack() } }] },
						},
					],
				},
			],
			updates: [{ elementId: "clip", changes: { filterStack: stack() } }],
		};
		const table: SharedCubeTable = {};
		const packed = referToSharedCubes({
			holder: timeline,
			intern: tableIntern(table),
		});
		expect(JSON.stringify(packed)).not.toContain('"values"');
		expect([...sharedCubeIdsOf({ holder: packed })]).toEqual([id]);
		expect(Object.keys(table)).toEqual([id]);
		const refs: unknown[] = [];
		mapSharedCubeSlots({
			holder: packed,
			map: (slot) => {
				refs.push(slot);
				return slot;
			},
		});
		expect(refs).toHaveLength(3);
		expect(refs.every((slot) => isSharedCubeRef(slot))).toBe(true);
	});
});

describe("what one request carries", () => {
	const first = cube({ size: 4, seed: 1 });
	const second = cube({ size: 4, seed: 2 });
	const table: SharedCubeTable = {};
	const update = (elementId: string, lut: CubeLut) =>
		referToSharedCubes({
			holder: {
				elementId,
				changes: {
					filterStack: {
						enabled: true,
						effects: [lutEffect({ id: "a", lut })],
					},
				},
			},
			intern: tableIntern(table),
		});
	const items = [
		update("e1", first),
		update("e2", first),
		update("e3", second),
		update("e4", first),
	];
	const cubeOf = (item: (typeof items)[number]) =>
		item.changes.filterStack.effects[0].color.lut.cube;

	it("writes each cube where it is first used and refers to it after", () => {
		const sent = new Set<string>();
		const { count, body } = takeRequestItems({
			items,
			table,
			sent,
			maxItems: 50,
			maxCubeBytes: Number.POSITIVE_INFINITY,
		});
		expect(count).toBe(4);
		expect(cubeOf(body[0])).toBe(first);
		expect(isSharedCubeRef(cubeOf(body[1]))).toBe(true);
		expect(cubeOf(body[2])).toBe(second);
		expect(isSharedCubeRef(cubeOf(body[3]))).toBe(true);
		expect([...sent].sort()).toEqual(
			[sharedCubeId({ cube: first }), sharedCubeId({ cube: second })].sort()
		);
		// A later request of the same run refers to what was sent.
		const later = takeRequestItems({
			items,
			table,
			sent,
			maxItems: 50,
			maxCubeBytes: Number.POSITIVE_INFINITY,
		});
		expect(later.body.every((item) => isSharedCubeRef(cubeOf(item)))).toBe(
			true
		);
	});

	it("stops before the item whose cube would not fit, but never sends nothing", () => {
		const oneCube = first.values.length * 19;
		const sent = new Set<string>();
		const head = takeRequestItems({
			items,
			table,
			sent,
			maxItems: 50,
			maxCubeBytes: oneCube,
		});
		expect(head.count).toBe(2);
		const tail = takeRequestItems({
			items: items.slice(head.count),
			table,
			sent,
			maxItems: 50,
			maxCubeBytes: 1,
		});
		expect(tail.count).toBe(2);
		expect(cubeOf(tail.body[0])).toBe(second);
		expect(
			takeRequestItems({
				items,
				table,
				sent: new Set(),
				maxItems: 3,
				maxCubeBytes: Number.POSITIVE_INFINITY,
			}).count
		).toBe(3);
	});

	it("leaves a reference to a cube the table does not hold", () => {
		const unknown = {
			elementId: "e9",
			changes: {
				filterStack: {
					enabled: true,
					effects: [
						lutEffect({ id: "a", lut: { sharedCubeId: "cube4-elsewhere" } }),
					],
				},
			},
		};
		const { body } = takeRequestItems({
			items: [unknown],
			table,
			sent: new Set(),
			maxItems: 50,
			maxCubeBytes: Number.POSITIVE_INFINITY,
		});
		expect(body[0]).toBe(unknown);
	});
});

describe("a filter on a whole track", () => {
	it("is one 64³ cube and 47 small updates instead of 47 cubes", () => {
		const heavy = cube({ size: 64 });
		const inline = {
			filterStack: {
				enabled: true,
				effects: [multiPassEffect({ id: "a", lut: heavy })],
			},
		};
		const oneClipBytes = JSON.stringify(inline).length;
		expect(oneClipBytes).toBeGreaterThan(10 * 1024 * 1024);
		const table: SharedCubeTable = {};
		const changes = referToSharedCubes({
			holder: inline,
			intern: tableIntern(table),
		});
		const { body } = takeRequestItems({
			items: Array.from({ length: 47 }, (_, index) => ({
				elementId: `clip-${index + 1}`,
				changes,
			})),
			table,
			sent: new Set(),
			maxItems: 50,
			maxCubeBytes: Number.POSITIVE_INFINITY,
		});
		const requestBytes = JSON.stringify({ updates: body }).length;
		// One cube and 46 references: about one clip's worth, not 47.
		expect(requestBytes).toBeLessThan(oneClipBytes + 64 * 1024);
		expect(JSON.stringify(body.slice(1)).length).toBeLessThan(64 * 1024);
	});
});
