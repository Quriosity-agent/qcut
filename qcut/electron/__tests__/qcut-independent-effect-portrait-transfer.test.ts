import { describe, expect, it } from "vitest";
import { panelMeshBytes } from "../qcut-independent-effect/panel-packet.js";
import { LANDMARK_BYTES } from "../qcut-independent-effect/effect-landmarks.js";
import {
	cartoonHead,
	portraitAssets,
} from "../qcut-independent-effect/portrait-transfer.js";
import { cartoonOpacity } from "../qcut-independent-effect/portrait-transfer-paint.js";
import { PORTRAIT_FLOW } from "../qcut-independent-effect/portrait-transfer-presets.js";
import {
	portraitBytes,
	decodePortraitFlow,
} from "../qcut-independent-effect/portrait-transfer-stream.js";
import { meshLayout } from "../qcut-independent-effect/tint-surface.js";

const texture = 512 * 512 * 4;
const agedHeader = 4 + 2 * panelMeshBytes;
const plane = 24 + 2 * texture;
const identity = [1, 0, 0, 0, 1, 0];

function writePlane({ bytes, start }: { bytes: Buffer; start: number }) {
	for (const [index, value] of identity.entries())
		bytes.writeFloatLE(value, start + 4 * index);
	bytes[start + 24] = 213;
	bytes[start + 24 + texture] = 124;
}

describe("NH paired colour and displacement streams", () => {
	it("supports two aged portraits and rejects stale data when either slot is absent", () => {
		const layout = "aged";
		const bytes = Buffer.alloc(portraitBytes({ layout }));
		const decode = () => decodePortraitFlow({ layout, bytes });
		expect(bytes.length).toBe(agedHeader + 2 * plane);
		expect(decode()).toBeNull();
		writePlane({ bytes, start: agedHeader });
		expect(decode).toThrow(/Orphaned/);
		bytes.writeUInt32LE(1);
		const sample = decode();
		expect(sample?.portraits).toHaveLength(1);
		expect(sample?.portraits[0].contour?.length).toBe(panelMeshBytes);
		bytes.writeFloatLE(1, 4 + panelMeshBytes);
		expect(decode).toThrow(/contour/);
		bytes.writeFloatLE(0, 4 + panelMeshBytes);
		bytes.writeFloatLE(Infinity, 4);
		expect(decode).toThrow(/contour/);
		bytes.writeFloatLE(0, 4);
		expect(sample?.portraits[0].matrix).toEqual(identity);
		expect(sample?.portraits[0].color[0]).toBe(213);
		expect(sample?.portraits[0].flow[0]).toBe(124);
		writePlane({ bytes, start: agedHeader + plane });
		expect(decode).toThrow(/Orphaned/);
		bytes.writeUInt32LE(2);
		expect(decode()?.portraits).toHaveLength(2);
		bytes.writeUInt32LE(3);
		expect(decode).toThrow(/Too many/);
	});

	it("rejects truncated, inverted and nonfinite projections", () => {
		const layout = "aged";
		const bytes = Buffer.alloc(portraitBytes({ layout }));
		expect(() =>
			decodePortraitFlow({ layout, bytes: bytes.subarray(1) })
		).toThrow(/size/);
		bytes.writeUInt32LE(1);
		writePlane({ bytes, start: agedHeader });
		for (const value of [Number.NaN, -1, 0, Infinity, 65537]) {
			bytes.writeFloatLE(value, agedHeader);
			expect(() => decodePortraitFlow({ layout, bytes })).toThrow(/projection/);
		}
	});

	it("pairs the cartoon surface with exactly one visible pose", () => {
		const layout = "cartoon";
		const bytes = Buffer.alloc(portraitBytes({ layout }));
		const decode = () => decodePortraitFlow({ layout, bytes });
		const mesh = meshLayout({ crowd: true }).packetBytes;
		const start = LANDMARK_BYTES + mesh;
		expect(bytes.length).toBe(start + 12 + plane);
		expect(decode()).toBeNull();
		bytes.writeUInt32LE(1, start);
		expect(decode).toThrow(/Orphaned/);
		bytes.writeFloatLE(1);
		expect(decode).toThrow(/Unpaired/);
		bytes.writeFloatLE(2, LANDMARK_BYTES);
		expect(decode).toThrow(/Unpaired/);
		bytes.writeFloatLE(1, LANDMARK_BYTES);
		writePlane({ bytes, start: start + 12 });
		expect(decode).toThrow(/Invalid portrait attributes/);
		bytes.writeUInt32LE(2, start + 4);
		bytes.writeUInt32LE(7, start + 8);
		expect(decode).toThrow(/Invalid portrait attributes/);
		bytes.writeUInt32LE(3, start + 8);
		const sample = decode();
		expect(sample?.attributes).toEqual({ trackId: 1, gender: 2, expType: 3 });
		expect(sample?.points).toHaveLength(106);
		expect(sample?.maskSurface?.length).toBe(mesh - 4);
		expect(sample?.portraits[0].flow[0]).toBe(124);
		bytes.writeInt32LE(-1, start + 4);
		expect(decode).toThrow(/Orphaned flow/);
		bytes.fill(0, start + 12);
		const undecided = decode();
		expect(undecided?.attributes?.gender).toBe(-1);
		expect(undecided?.portraits).toHaveLength(0);
		expect(undecided?.maskSurface?.length).toBe(mesh - 4);
	});

	it("rejects missing artwork and an incomplete scene before loading a pack", async () => {
		const [aged, cartoon] = PORTRAIT_FLOW;
		expect([aged.layout, cartoon.layout]).toEqual(["aged", "cartoon"]);
		expect(
			await portraitAssets({ profile: { ...aged, images: [] } })
		).toBeUndefined();
		expect(
			await portraitAssets({ profile: { ...cartoon, files: [] } })
		).toBeUndefined();
	});
});

describe("cartoon makeup", () => {
	it("preserves the selected art with the track and resets the blush on loss or seek", () => {
		const apply = cartoonOpacity();
		const attrs = { gender: 1, expType: 3, trackId: 2 } as const;
		expect(apply({ seconds: 0 })).toEqual([0, 0, 0]);
		expect(apply({ attributes: attrs, seconds: 0.2 })).toEqual([1, 0.8, 0.4]);
		expect(
			apply({ attributes: { ...attrs, gender: 2 }, seconds: 0.3 })[2]
		).toBeCloseTo(0.6664);
		expect(apply({ attributes: attrs, seconds: 0.4 })).toEqual([1, 0.8, 0.8]);
		expect(
			apply({ attributes: { ...attrs, expType: 1 }, seconds: 0.5 })[2]
		).toBeCloseTo(0.5336);
		expect(
			apply({ attributes: { ...attrs, trackId: 3, gender: 2 }, seconds: 0.6 })
		).toEqual([2, 0.8, 0.4]);
		expect(apply({ attributes: attrs, seconds: 0.1 })).toEqual([1, 0.8, 0.4]);
		expect(apply({ seconds: 1 })).toEqual([0, 0, 0]);
		expect(apply({ attributes: attrs, seconds: 1.1 })).toEqual([1, 0.8, 0.4]);
	});
	it("anchors the crop in bottom-left pixels and smooths size independently of scale", () => {
		const canvas = { width: 1000, height: 1000 };
		const makePoints = ({ span }: { span: number }) => {
			const points = Array.from({ length: 106 }, () => ({ x: 500, y: 400 }));
			points[2].x -= span / 2;
			points[30].x += span / 2;
			return points;
		};
		const state: { size?: number } = {};
		const head = ({ span }: { span: number }) =>
			cartoonHead({ ...canvas, state, points: makePoints({ span }) });
		expect(head({ span: 100 }).slice(0, 3)).toEqual([500, 600, 1.1]);
		expect(head({ span: 300 })[2]).toBeCloseTo(1.05);
		expect(state.size).toBeCloseTo(210);
		expect(head({ span: 500 })[2]).toBe(1);
		expect(cartoonHead({ ...canvas, points: [] })[2]).toBe(1);
		expect(() => head({ span: 0 })).toThrow(/Degenerate/);
		expect(() => cartoonHead({ ...canvas, points: [{ x: 0, y: 0 }] })).toThrow(
			/Incomplete/
		);
	});
	it("measures the cropped head on the detector grid before temporal smoothing", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 540, y: 960 }));
		const state: { size?: number } = {};
		const head = ({ span }: { span: number }) => {
			points[2].x = 540 - span / 2;
			points[30].x = 540 + span / 2;
			return cartoonHead({ width: 1080, height: 1920, points, state });
		};
		expect(head({ span: 171.5 })[4]).toBeCloseTo(1.1 * 1.5 * 171);
		head({ span: 210.95 });
		expect(state.size).toBeCloseTo(1.5 * (0.8 * 171 + 0.2 * 210));
		expect(head({ span: 326.5 })[2]).toBeCloseTo(1.05);
	});
	it("uses only the visible anchors when a face crosses the frame edge", () => {
		const points = Array.from({ length: 106 }, () => ({ x: -30, y: 70 }));
		const head = () => cartoonHead({ width: 360, height: 640, points });
		expect(head().slice(0, 3)).toEqual([-1, -1, 1]);
		points[74] = { x: 20, y: 80 };
		expect(head().slice(0, 2)).toEqual([20, 560]);
		points[77] = { x: 40, y: 70 };
		points[2] = { x: 120, y: 0 };
		points[46] = { x: 360, y: 150 };
		expect(head().slice(0, 2)).toEqual([30, 565]);
	});
});
