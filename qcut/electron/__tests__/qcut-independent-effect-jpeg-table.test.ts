// @vitest-environment node
import { describe, expect, it } from "vitest";
import { untaggedTable } from "../qcut-independent-effect/jpeg-table.js";

function segment({ marker, payload }: { marker: number; payload: Buffer }) {
	const size = payload.length + 2;
	return Buffer.concat([
		Buffer.from([0xff, marker, size >> 8, size & 255]),
		payload,
	]);
}
const start = Buffer.from([0xff, 0xd8]);
const signature = Buffer.from("ICC_PROFILE\0", "ascii");
const profile = segment({
	marker: 0xe2,
	payload: Buffer.concat([signature, Buffer.from([1, 2, 7, 255])]),
});
const scan = Buffer.concat([
	Buffer.from([255, 218, 0, 2]),
	profile,
	Buffer.from([255, 217]),
]);

describe("numeric JPEG color tables", () => {
	it("removes only profile segments without touching the pinned asset or the scan", () => {
		const other = segment({ marker: 0xe2, payload: Buffer.from("MPF\0") });
		const exif = segment({ marker: 0xe1, payload: signature });
		const bytes = Buffer.concat([
			start,
			other,
			profile,
			exif,
			Buffer.from([255]),
			profile,
			scan,
		]);
		const original = Buffer.from(bytes);
		expect(untaggedTable({ bytes })).toEqual(
			Buffer.concat([start, other, exif, scan])
		);
		expect(bytes).toEqual(original);
	});
	it("passes untagged tables through without allocating another image", () => {
		const bytes = Buffer.concat([
			start,
			segment({ marker: 0xe2, payload: Buffer.from("ICC") }),
			scan,
		]);
		expect(untaggedTable({ bytes })).toBe(bytes);
	});
	for (const suffix of [
		[],
		[255],
		[255, 226, 0, 0],
		[255, 226, 0, 1],
		[255, 226, 255, 255],
		[255, 226, 0],
		[0, 1],
	]) {
		it("rejects broken segment " + suffix.join("-"), () => {
			const bytes = Buffer.concat([start, profile, Buffer.from(suffix)]);
			expect(() => untaggedTable({ bytes })).toThrow(/segment/);
		});
	}
	it("rejects non-JPEG data before scanning", () => {
		expect(() => untaggedTable({ bytes: Buffer.from("png") })).toThrow(
			/header/
		);
	});
});
