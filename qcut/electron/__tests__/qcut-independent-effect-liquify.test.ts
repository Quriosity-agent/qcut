// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	faceVertices,
	liquifyActions,
	liquifyScene,
	subdivision,
} from "../qcut-independent-effect/liquify-assets.js";
import {
	controlPoints,
	liquifyPoints,
} from "../qcut-independent-effect/liquify-grid.js";
import {
	liquifyPass,
	liquifySurface,
	steps,
} from "../qcut-independent-effect/liquify-pass.js";
import { panelSlotCount } from "../qcut-independent-effect/effect-landmarks.js";
import { contourPass } from "../qcut-independent-effect/panel-contour.js";
import { panelMeshBytes } from "../qcut-independent-effect/panel-packet.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { liquifyOverlay } from "../qcut-independent-effect/liquify-overlay.js";
import { sceneFxaa } from "../qcut-independent-effect/scene-fxaa.js";
import { LIQUIFY_PROFILES } from "../qcut-independent-effect/liquify-presets.js";

const width = 400,
	height = 200;
function face({ yaw = 0, dx = 0 } = {}) {
	const points = Array.from({ length: 106 }, (_, i) => ({
		x: dx + 110 + i,
		y: 68 + i * 0.24,
	}));
	for (const [i, id] of [43, 49, 87, 93, 16].entries())
		points[id] = { x: dx + 200, y: 60 + i * 20 };
	points[74] = { x: dx + 160, y: 75 };
	points[77] = { x: dx + 240, y: 75 };
	return { points, yaw };
}
function topology() {
	const bytes = Buffer.alloc(1245 * 6);
	for (let k = 0; k < 1245; k++) {
		bytes.writeUInt16LE(1, k * 6 + 2);
		bytes.writeUInt16LE(k + 2, k * 6 + 4);
	}
	return bytes;
}
function numbers({ key, values }: { key: string; values: number[] }) {
	const bytes = Buffer.alloc(12 + 16 * values.length);
	bytes.writeUInt32LE(0xd7d69b78, 0);
	bytes.writeUInt32LE(34, 4);
	bytes.writeUInt32LE(values.length, 8);
	for (const [i, v] of values.entries()) {
		const p = 12 + i * 16;
		bytes.writeUInt32LE(0xae984700, p);
		bytes.writeUInt32LE(5, p + 4);
		bytes.writeDoubleLE(v, p + 8);
	}
	return Buffer.concat([Buffer.from(key), bytes]);
}
const commands = [0, 1, 0, 0, 0, 1, 74, 0.5, 1, 1, 0, 0, 0, 0, 0, 77, 1, 0.5];
function fixture({ values = commands, invalidIndex = false } = {}) {
	const indices = Array.from({ length: 13416 }, (_, i) => i % faceVertices);
	if (invalidIndex) indices[1] = faceVertices;
	return Buffer.concat([
		Buffer.from("FS_V6Params_3"),
		numbers({ key: "FS_V6Params_12_34", values }),
		numbers({ key: "FDV6_Indices", values: indices }),
	]);
}
function packed({
	indices = false,
	values,
}: {
	indices?: boolean;
	values: number[];
}) {
	const stride = indices ? 2 : 4;
	const bytes = Buffer.alloc(12 + stride * values.length);
	bytes.writeUInt32LE(indices ? 0x6b282c5f : 0xcf7a586e, 0);
	bytes.writeUInt32LE(indices ? 22 : 24, 4);
	bytes.writeUInt32LE(values.length, 8);
	for (const [index, value] of values.entries()) {
		const start = 12 + index * stride;
		if (indices) bytes.writeUInt16LE(value, start);
		else bytes.writeFloatLE(value, start);
	}
	return Buffer.concat([
		Buffer.from(indices ? "FDV6_Indices" : "FS_V6Params_9"),
		bytes,
	]);
}

function actionsAt({ degrees }: { degrees: number }) {
	const yaw = Math.fround((degrees * Math.PI) / 180);
	const anchors = controlPoints({ sample: face({ yaw }), width, height });
	return steps({
		anchors,
		yaw,
		width,
		height,
		actions: Float32Array.from(commands),
	});
}

describe("portable liquify materials", () => {
	it("keeps unverified effects and model bytes out of the two scene references", () => {
		const pair = LIQUIFY_PROFILES.filter((p) =>
			["委屈丑丑脸", "奇行种"].includes(p.name)
		);
		expect(pair).toHaveLength(2);
		for (const profile of pair) {
			expect(profile.scene.sha256).toMatch(/^[a-f0-9]{64}$/);
			expect(profile.scene.size).toBeGreaterThan(200000);
		}
	});
	it("requires backward references to three distinct vertices", () => {
		const bytes = topology();
		expect(subdivision({ bytes })).toHaveLength(3735);
		expect(() => subdivision({ bytes: bytes.subarray(1) })).toThrow(/length/);
		bytes.writeUInt16LE(209, 4);
		expect(() => subdivision({ bytes })).toThrow(/subdivision/);
		bytes.writeUInt16LE(1, 4);
		expect(() => subdivision({ bytes })).toThrow(/subdivision/);
	});
	it("reads packed action and index arrays and honors occurrence across encodings", () => {
		const a = packed({ values: commands });
		const indices = packed({
			indices: true,
			values: Array.from({ length: 13416 }, (_, i) => i % faceVertices),
		});
		const full = Buffer.concat([a, indices]);
		expect(liquifyScene({ bytes: full })).toEqual(
			liquifyScene({ bytes: fixture() })
		);
		const alt = commands.slice(9);
		const legacy = numbers({ key: "FS_V6Params_2", values: alt });
		expect([
			...liquifyActions({ bytes: Buffer.concat([a, legacy]), occurrence: 1 }),
		]).toEqual(alt);
		expect([
			...liquifyActions({ bytes: Buffer.concat([legacy, a]), occurrence: 1 }),
		]).toEqual(commands);
		expect(() => liquifyScene({ bytes: full.subarray(0, -1) })).toThrow(
			/truncated/
		);
		for (const occurrence of [1, -1, 0.5, Infinity, Number.NaN]) {
			expect(() => liquifyActions({ bytes: a, occurrence })).toThrow();
		}
	});
	it("rejects mismatched, oversized and non-finite packed action data", () => {
		for (const value of [Number.NaN, Infinity, 65536]) {
			const values = [...commands];
			values[1] = value;
			expect(() => liquifyActions({ bytes: packed({ values }) })).toThrow(
				/Invalid face scene value/
			);
		}
		const bytes = packed({ values: commands });
		const offset = Buffer.byteLength("FS_V6Params_9");
		bytes.writeUInt32LE(22, offset + 4);
		expect(() => liquifyActions({ bytes })).toThrow(/truncated/);
		bytes.writeUInt32LE(24, offset + 4);
		bytes.writeUInt32LE(0xffffffff, offset + 8);
		expect(() => liquifyActions({ bytes })).toThrow(/truncated/);
	});
	it("parses bounded typed arrays and rejects a wrong vertex count or range", () => {
		const bytes = fixture(),
			scene = liquifyScene({ bytes });
		expect(scene.indices).toHaveLength(13416);
		expect([...scene.actions]).toEqual(commands);
		expect(() => liquifyScene({ bytes: bytes.subarray(0, -1) })).toThrow();
		expect(() =>
			liquifyScene({ bytes: fixture({ invalidIndex: true }) })
		).toThrow(/surface/);
	});
	it.each([
		[0, 3],
		[0, -1],
		[6, 106],
		[6, 1.5],
		[7, 0],
		[8, 2],
		[8, Number.NaN],
	])("rejects field %d with value %s", (field, value) => {
		const values = [...commands];
		values[field] = value;
		expect(() => liquifyScene({ bytes: fixture({ values }) })).toThrow();
	});
	it("changes radius at 57 degrees and attenuates opposite sides from 20 degrees", () => {
		const flat = actionsAt({ degrees: 0 }),
			left = actionsAt({ degrees: 30 }),
			right = actionsAt({ degrees: -30 });
		expect(flat[0]).toBe(160);
		expect(flat[1]).toBe(125);
		expect(flat[5]).toBeCloseTo(40.04, 3);
		expect(actionsAt({ degrees: 19.9 })[6]).toBe(1);
		expect(left[6]).toBeCloseTo(1 - (10 / 70) ** 0.3, 5);
		expect(left[13]).toBe(0.5);
		expect(right[6]).toBe(1);
		expect(right[13]).toBeCloseTo(0.5 * left[6], 5);
		for (const degrees of [56.9, 57.1, 74]) {
			const a = (degrees * Math.PI) / 180;
			const ratio =
				degrees >= 57 ? 1 / (Math.cos(a) + 0.001) : 1.001 + Math.sin(a);
			expect(actionsAt({ degrees })[5]).toBeCloseTo(40 * ratio, 3);
		}
	});
	it("builds the contour thirds, recursive interior and eight rings without mutating the anchors", () => {
		const anchors = controlPoints({ sample: face(), width, height });
		const copy = anchors.slice();
		const points = liquifyPoints({
			anchors,
			yaw: 0,
			triples: subdivision({ bytes: topology() }),
		});
		expect(points).toHaveLength(4540);
		expect(points.every(Number.isFinite)).toBe(true);
		expect(points[208]).toBeCloseTo(
			anchors[0] + (anchors[2] - anchors[0]) / 3,
			6
		);
		expect(points[418]).toBeCloseTo((points[0] + points[2] + points[4]) / 3, 6);
		expect(anchors).toEqual(copy);
	});
	it("indexes typed programs independently of references and rejects truncated secondary data", () => {
		const second = commands.slice(0, 9);
		const bytes = Buffer.concat([
			fixture(),
			Buffer.from("FS_V6Params_2"),
			numbers({ key: "FS_V6Params_2_0", values: second }),
		]);
		expect([...liquifyActions({ bytes })]).toEqual(commands);
		expect([...liquifyActions({ bytes, occurrence: 1 })]).toEqual(second);
		expect(() => liquifyActions({ bytes, occurrence: 2 })).toThrow("truncated");
		expect(() =>
			liquifyActions({ bytes: bytes.subarray(0, -1), occurrence: 1 })
		).toThrow("truncated");
	});
	it("chains both face slots from each program into the perspective postprocess", () => {
		const graph = layerGraph({ width, height });
		const layout = {
			graph,
			width,
			height,
			...liquifyScene({ bytes: fixture() }),
			triples: subdivision({ bytes: topology() }),
		};
		const first = liquifyPass(layout);
		const second = liquifyPass({
			...layout,
			source: first.output,
			surface: -2,
		});
		sceneFxaa({ graph, width, height, source: second.output });
		expect(graph.passes.map((p) => p.inputs)).toEqual([
			{ original: 0, surface: -1 },
			{ original: 1, surface: -1 },
			{ original: 2, surface: -2 },
			{ original: 3, surface: -2 },
			{ scene: 4 },
		]);
	});
	it("advances the independent drop clocks while hiding planes on face loss", () => {
		const profile = LIQUIFY_PROFILES.find((p) => p.overlay === "drops");
		if (!profile) throw new Error("Missing drop preset");
		const read = liquifyOverlay({ profile, width, height });
		const frame = read({ sample: null, seconds: 0.5 });
		expect(frame.planes).toEqual(Array(54).fill(0));
		expect(frame.indices).toEqual([5, 8, 8, 8, 8, 8]);
		expect(read({ sample: null, seconds: 0 }).indices).toEqual([
			0, 0, 0, 0, 0, 0,
		]);
		expect(() =>
			liquifyOverlay({
				profile: { ...profile, streams: profile.streams.slice(1) },
				width,
				height,
			})
		).toThrow();
	});
	it("preserves published makeup order across both warps and clears every lost subject", () => {
		const graph = layerGraph({ width, height });
		const contour = contourPass({
			graph,
			width,
			height,
			count: panelSlotCount,
			surface: -4,
			indices: Buffer.alloc(6),
		});
		const warp = liquifyPass({
			graph,
			width,
			height,
			slots: panelSlotCount,
			source: contour.output,
			...liquifyScene({ bytes: fixture() }),
			triples: subdivision({ bytes: topology() }),
		});
		const subjects = Array.from({ length: panelSlotCount }, (_, i) => {
			const item = face({ dx: i * 4 });
			item.points[0].x -= i * 10;
			return { ...item, contour: Buffer.alloc(panelMeshBytes, i + 1) };
		});
		const sample = { ...subjects[0], peers: subjects.slice(1) };
		for (const [encode, stride] of [
			[contour.encode, panelMeshBytes],
			[warp.encode, liquifySurface.width * 8],
		] as const) {
			const all = encode({ sample });
			expect(all.length).toBe(stride * panelSlotCount);
			for (const [i, subject] of subjects.entries()) {
				const single = encode({ sample: subject });
				expect(
					all
						.subarray(i * stride, (i + 1) * stride)
						.equals(single.subarray(0, stride))
				).toBe(true);
				expect(single.subarray(stride).some(Boolean)).toBe(false);
			}
			expect(encode({ sample: null }).some(Boolean)).toBe(false);
			expect(() => encode({ sample: { ...sample, peers: subjects } })).toThrow(
				/Too many/
			);
		}
	});
	it("restricts a single distortion to the first published face", () => {
		const graph = layerGraph({ width, height });
		const { encode } = liquifyPass({
			graph,
			width,
			height,
			slots: 1,
			...liquifyScene({ bytes: fixture() }),
			triples: subdivision({ bytes: topology() }),
		});
		const first = face();
		const second = face({ dx: 20 });
		const one = encode({ sample: first });
		const pair = encode({
			sample: { ...first, secondary: second, peers: [second] },
		});
		expect(graph.passes).toHaveLength(1);
		expect(pair.equals(one)).toBe(true);
		expect(one.length).toBe(liquifySurface.width * 2 * 4);
	});
	it("clears the second person and the empty frame independently", () => {
		const graph = layerGraph({ width, height });
		const { encode } = liquifyPass({
			graph,
			width,
			height,
			...liquifyScene({ bytes: fixture() }),
			triples: subdivision({ bytes: topology() }),
		});
		const first = face(),
			second = face({ dx: 20 });
		const pair = encode({ sample: { ...first, secondary: second } });
		expect(liquifySurface.width).toBeLessThanOrEqual(4096);
		expect(pair.length).toBe(liquifySurface.width * liquifySurface.height * 4);
		const single = encode({ sample: first });
		const half = single.length / 2;
		expect(pair.subarray(0, half).equals(single.subarray(0, half))).toBe(true);
		expect(pair.subarray(half).some((v) => v !== 0)).toBe(true);
		expect(single.subarray(half).some((v) => v !== 0)).toBe(false);
		expect(encode({ sample: null }).some((v) => v !== 0)).toBe(false);
	});
});
