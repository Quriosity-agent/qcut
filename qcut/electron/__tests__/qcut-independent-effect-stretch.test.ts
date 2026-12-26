// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	readStretchRig,
	stretchControls,
} from "../qcut-independent-effect/stretch-controls.js";
import {
	stretchPass,
	stretchOrder,
} from "../qcut-independent-effect/stretch-pass.js";

const width = 1080,
	height = 1920;
function rigBytes() {
	const marker = Buffer.from([0x28, 0xfd, 0x9f, 0xbc, 26, 0, 0, 0]);
	function vector({ values }: { values: number[] }) {
		const bytes = Buffer.alloc(4 + 4 * values.length);
		bytes.writeUInt32LE(values.length / 2);
		for (const [i, n] of values.entries()) bytes.writeFloatLE(n, 4 + i * 4);
		return Buffer.concat([marker, bytes]);
	}
	const reference = [0, 0, 1, 0, 0, -1, 1, -1, ...Array<number>(204).fill(0)];
	const heightBlock = Buffer.alloc(20);
	heightBlock.writeUInt32LE(960, 16);
	return Buffer.concat([
		Buffer.from("FaceStretch_entity_1"),
		vector({ values: [0, 0, 0.5, -0.5] }),
		vector({ values: [0.25, -0.75, 1, -1] }),
		vector({ values: reference }),
		heightBlock,
		Buffer.from([
			0x5f, 0x2c, 0x28, 0x6b, 22, 0, 0, 0, 4, 0, 0, 0, 0, 0, 1, 0, 2, 0, 3, 0,
		]),
	]);
}
function box({ w = 41, h = 42 } = {}) {
	return {
		points: [
			{ x: 60, y: 180 },
			{ x: 60 + 3 * w, y: 180 },
			{ x: 60, y: 180 - 3 * h },
			{ x: 60 + 3 * w, y: 180 - 3 * h },
		],
	};
}
describe("tracked face stretch", () => {
	it("reproduces an affine map at exact and interior controls, fixing all four canvas corners", () => {
		const rig = readStretchRig({ bytes: rigBytes() });
		expect(rig.designHeight).toBe(960);
		const { project, count } = stretchControls({ rig, width, height });
		expect(count).toBe(6);
		const sample = {
			points: [
				{ x: 4, y: 1900 },
				{ x: 12, y: 1896 },
				{ x: 8, y: 1888 },
				{ x: 16, y: 1884 },
			],
		};
		expect([...project({ sample })]).toEqual([
			4,
			20,
			9,
			30,
			10,
			28,
			16,
			36,
			0,
			0,
			0,
			0,
			0,
			height,
			0,
			height,
			width,
			0,
			width,
			0,
			width,
			height,
			width,
			height,
		]);
	});
	it("rejects malformed fields, duplicate or missing anchors and a singular reference", () => {
		const bytes = rigBytes();
		expect(() => readStretchRig({ bytes: bytes.subarray(0, -1) })).toThrow();
		expect(() => readStretchRig({ bytes: Buffer.alloc(0) })).toThrow();
		for (const id of [1, 106]) {
			const corrupted = Buffer.from(bytes);
			corrupted.writeUInt16LE(id, bytes.length - 2);
			expect(() => readStretchRig({ bytes: corrupted })).toThrow();
		}
		const rig = readStretchRig({ bytes });
		rig.reference.fill(0);
		expect(() => stretchControls({ rig, width, height })).toThrow(/Singular/);
		bytes.writeFloatLE(
			Number.NaN,
			Buffer.byteLength("FaceStretch_entity_1") + 12
		);
		expect(() => readStretchRig({ bytes })).toThrow(/coordinate/);
	});
	it("matches normalized rectangle order for transposed equal-area detections", () => {
		const secondary = box({ w: 42, h: 41 });
		const sample = { ...box(), secondary };
		expect(stretchOrder({ sample, width, height })).toEqual([
			secondary,
			sample,
		]);
		expect(
			stretchOrder({
				sample: { ...secondary, secondary: box() },
				width,
				height,
			})[0]
		).toHaveProperty("secondary");
		expect(
			stretchOrder({ sample: { ...box(), secondary: box() }, width, height })[0]
		).toHaveProperty("secondary");
	});
	it("switches both passes on the frame the count changes, clearing stale controls", () => {
		const rig = readStretchRig({ bytes: rigBytes() });
		const graph = layerGraph({ width, height });
		const { texture, encode } = stretchPass({
			rig,
			width,
			height,
			graph,
			source: -1,
		});
		const one = box();
		const pair = { ...one, secondary: box({ w: 34 }) };
		for (const [sample, n] of [
			[pair, 2],
			[one, 1],
			[null, 0],
			[one, 1],
		] as const) {
			const packed = encode({ sample });
			expect(packed).toHaveLength(texture.width * texture.height * 4);
			expect(packed.subarray(texture.width * n * 4).some((v) => v !== 0)).toBe(
				false
			);
			const timing = graph.timing({ seconds: 0, time: 0, duration: 1 });
			expect([timing.readFloatLE(0), timing.readFloatLE(32)]).toEqual([
				n > 0 ? 6 : 0,
				n > 1 ? 6 : 0,
			]);
		}
	});
});
