import { describe, expect, it } from "vitest";
import { textureRouter } from "../qcut-independent-effect/template-textures.js";

function stream() {
	const route = textureRouter({ count: 3, size: 1 });
	const storage: number[] = [];
	return ({ values, active }: { values: number[]; active?: number[] }) => {
		const input = Uint8Array.of(0);
		const [map, ...packets] = route({
			input,
			active,
			slots: values.map((v) => Uint8Array.of(v)),
		});
		let uploads = 0;
		for (const unit of [0, 1, 2]) {
			if (!map.includes(unit)) continue;
			const flag = packets.shift()?.[0];
			if (flag === 1) {
				storage[unit] = packets.shift()?.[0] ?? -1;
				uploads++;
			} else expect(flag).toBe(0);
		}
		expect(packets).toHaveLength(0);
		return { uploads, values: Array.from(map, (unit) => storage[unit]) };
	};
}
describe("resident template textures", () => {
	it("resolves late hits before eviction, reorders and reuses duplicate inputs", () => {
		const draw = stream();
		for (const [values, uploads] of [
			[[1, 2, 3], 3],
			[[4, 1, 2], 1],
			[[2, 4, 1], 0],
			[[2, 5, 5], 1],
			[[8, 8, 8], 1],
		] as const)
			expect(draw({ values: [...values] })).toEqual({ values, uploads });
	});
	it("skips hidden planes and restores their current pixels on reentry", () => {
		const draw = stream();
		expect(draw({ values: [3, 4, 5], active: [1] })).toEqual({
			values: [4, 4, 4],
			uploads: 1,
		});
		expect(draw({ values: [8, 4, 6] })).toEqual({
			values: [8, 4, 6],
			uploads: 2,
		});
		expect(draw({ values: [1, 2, 6], active: [2, 0] })).toEqual({
			values: [1, 6, 6],
			uploads: 1,
		});
	});
	it("snapshots recycled views and honors offsets", () => {
		const route = textureRouter({ count: 3, size: 1 });
		const input = Buffer.from([1, 2, 3]).subarray(1, 2);
		expect(route({ input })).toHaveLength(3);
		expect(route({ input })).toHaveLength(2);
		input[0] = 7;
		const packets = route({ input });
		expect(packets).toHaveLength(3);
		expect(packets[2]).toEqual(Buffer.of(7));
	});
	it("rejects invalid geometry, bindings and malformed hidden planes", () => {
		const input = Buffer.alloc(1);
		const route = textureRouter({ count: 2, size: 1 });
		for (const count of [0, 11, 1.5])
			expect(() => textureRouter({ count, size: 1 })).toThrow();
		for (const active of [[], [1.5], [-1], [2]])
			expect(() => route({ input, active })).toThrow();
		expect(() => route({ input, slots: [input] })).toThrow();
		expect(() =>
			route({ input, slots: [input, Buffer.alloc(0)], active: [0] })
		).toThrow();
	});
});
