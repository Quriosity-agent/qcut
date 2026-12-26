import { describe, expect, it } from "vitest";
import {
	parseWarpTemplate,
	readDisplacement,
} from "../qcut-independent-effect/warp-asset.js";

function field({
	part,
	index = 4,
}: {
	part: "organ" | "boundary";
	index?: number;
}) {
	const name = "merge_" + part,
		start = 148 + name.length;
	const bytes = Buffer.alloc(start + 32);
	bytes.writeUInt32LE(name.length, 124);
	bytes.write(name, 128);
	bytes.writeUInt32LE(1, start - 4);
	bytes.writeFloatLE(1.25, start);
	bytes.writeFloatLE(-0.75, start + 4);
	bytes.writeUInt32LE(1, start + 24);
	bytes.writeUInt32LE(index, start + 28);
	return bytes;
}
function template() {
	const bytes = Buffer.alloc(6884);
	for (const [offset, count] of [
		[0x118, 140],
		[0x35c, 146],
	]) {
		bytes.writeUInt32LE(count, offset - 4);
		for (let i = 0; i < count; i++) bytes.writeFloatLE(i - 5, offset + 4 * i);
	}
	for (const [offset, count] of [
		[0x5b8, 194],
		[0xbdc, 396],
		[0x1220, 561],
	])
		bytes.writeUInt32LE(count, offset - 4);
	return {
		bytes,
		boundary: field({ part: "boundary" }),
		organ: field({ part: "organ" }),
	};
}

describe("local face warp assets", () => {
	it("recognizes the optional object identifier only with its complete field tags", () => {
		const src = field({ part: "organ" });
		const header = Buffer.alloc(32);
		header.writeUInt32LE(0x7c978a2e);
		header.writeUInt32LE(24, 4);
		header.writeUInt32LE(0x7c85fe0e, 8);
		header.writeUInt32LE(36, 12);
		const bytes = Buffer.concat([
			src.subarray(0, 108),
			header,
			src.subarray(108),
		]);
		const read = () =>
			readDisplacement({ bytes, part: "organ", columns: 3, rows: 3 });
		expect(read().offsets[8]).toBe(1.25);
		bytes.writeUInt32LE(35, 120);
		expect(read).toThrow();
	});
	it("activates all four cells touching a sparse displacement", () => {
		const data = readDisplacement({
			bytes: field({ part: "organ" }),
			part: "organ",
			columns: 3,
			rows: 3,
		});
		expect([...data.offsets.slice(8, 10)]).toEqual([1.25, -0.75]);
		expect([...data.cells]).toEqual([1, 1, 0, 1, 1, 0, 0, 0, 0]);
	});
	it("keeps the first column separate from the previous row", () => {
		const data = readDisplacement({
			bytes: field({ part: "boundary", index: 3 }),
			part: "boundary",
			columns: 3,
			rows: 3,
		});
		expect([...data.cells]).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0]);
	});
	it("reads the two independent topologies and signed coordinates", () => {
		const result = parseWarpTemplate(template());
		expect(result.x[1]).toBe(-4);
		expect(result.y.length).toBe(146);
		expect(result.reference.length).toBe(388);
		expect(result.organ.triangles.length).toBe(187 * 3);
		expect(result.boundary.triangles.length).toBe(132 * 3);
	});
	it.each([
		"wrong segment",
		"trailing data",
		"truncated",
		"out of range",
		"invalid offset",
		"count mismatch",
		"duplicate",
	])("rejects %s", (kind) => {
		const args = template(),
			start = 159;
		if (kind === "wrong segment") args.organ = args.boundary;
		if (kind === "trailing data")
			args.organ = Buffer.concat([args.organ, Buffer.alloc(4)]);
		if (kind === "truncated") args.organ = args.organ.subarray(0, 124);
		if (kind === "out of range")
			args.organ.writeUInt32LE(140 * 146, start + 28);
		if (kind === "invalid offset") args.organ.writeFloatLE(Number.NaN, start);
		if (kind === "count mismatch") args.organ.writeUInt32LE(2, start + 24);
		if (kind === "duplicate") {
			args.organ = Buffer.concat([args.organ, Buffer.alloc(12)]);
			args.organ.writeUInt32LE(2, start - 4);
			args.organ.writeUInt32LE(2, start + 32);
			args.organ.writeUInt32LE(4, start + 36);
			args.organ.writeUInt32LE(4, start + 40);
		}
		expect(() => parseWarpTemplate(args)).toThrow(/deformation/);
	});
	it.each([
		"truncated",
		"bad point",
		"axis order",
		"triangle",
	])("rejects invalid template %s", (kind) => {
		const args = template();
		if (kind === "truncated") args.bytes = args.bytes.subarray(1);
		if (kind === "bad point") args.bytes.writeFloatLE(Infinity, 0x5b8);
		if (kind === "axis order") args.bytes.writeFloatLE(-6, 0x11c);
		if (kind === "triangle") args.bytes.writeUInt32LE(194, 0xbdc);
		expect(() => parseWarpTemplate(args)).toThrow(/deformation/);
	});
});
