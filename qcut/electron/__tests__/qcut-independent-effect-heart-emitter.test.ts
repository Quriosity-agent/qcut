// @vitest-environment node
import type { RigNode } from "../qcut-independent-effect/scene-rig.js";
import { sceneProjection } from "../qcut-independent-effect/vision-capture.js";
import { describe, expect, it } from "vitest";
import { scaledLiquifyActions } from "../qcut-independent-effect/face-liquify.js";
import {
	heartEmitter,
	maxHearts,
} from "../qcut-independent-effect/heart-emitter.js";
import { heartMaterial } from "../qcut-independent-effect/heart-material.js";
import {
	type HeartRig,
	readHeartRig,
} from "../qcut-independent-effect/heart-scene.js";
import { rotate } from "../qcut-independent-effect/face-rotation.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { LIQUIFY_PROFILES } from "../qcut-independent-effect/liquify-presets.js";

const canvas = { width: 480, height: 640 };
const rig: HeartRig = {
	offsets: [
		[-3, 0, 1],
		[3, 0, 1],
	],
	directions: [
		[-0.3, -2, 1],
		[0.3, -2, 1],
	],
	pool: Array.from({ length: 17 }, (_, index) => rotate({ z: index * 0.04 })),
};
function pose({ x = 0 }: { x?: number } = {}) {
	return { points: [], camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, -50] };
}
function fixture() {
	const rotation = Buffer.concat([
		Buffer.from("localOrientation"),
		Buffer.from("b1ce36980f000000", "hex"),
		Buffer.alloc(16),
	]);
	rotation.writeFloatLE(1, rotation.length - 4);
	const nodes = new Map<number, RigNode>();
	for (const [id, parent, x] of [
		[9, 8, 3],
		[10, 8, 4],
		[14, 9, 5],
		[15, 10, 6],
	]) {
		nodes.set(id, {
			parent,
			position: Float32Array.of(x, 0, 0),
			rotation: Float32Array.of(0, 0, 0, 1),
			scale: Float32Array.of(1, 1, 1),
		});
	}
	return { bytes: Buffer.concat(Array<Buffer>(17).fill(rotation)), nodes };
}

describe("heart shot overlay", () => {
	it("preserves each overlay's calibrated camera and keeps pure deformations camera-free", () => {
		for (const profile of LIQUIFY_PROFILES) {
			const expected = profile.overlay
				? { drops: "sprite", wilt: "portrait", "heart-shots": "vertical" }[
						profile.overlay
					]
				: undefined;
			expect(sceneProjection({ profile })).toBe(expected);
		}
	});
	it("binds the two V6 passes to the distortion control, never the texture size", () => {
		const profile = LIQUIFY_PROFILES.find(
			({ overlay }) => overlay === "heart-shots"
		);
		expect(profile).toMatchObject({
			slider: "effects_adjust_distortion",
			defaultValue: 1,
			scene: { secondProgram: 2 },
		});
		const actions = Float32Array.from({ length: 18 }, (_, i) => (i + 1) / 32);
		const identity = scaledLiquifyActions({ actions, strength: 1 });
		expect(identity).toBe(actions);
		for (const strength of [0, 0.5]) {
			const result = scaledLiquifyActions({ actions, strength });
			expect(result[8]).toBe(actions[8] * strength);
			expect(result[17]).toBe(actions[17] * strength);
			expect(result.slice(0, 8)).toEqual(actions.slice(0, 8));
			expect(result.slice(9, 17)).toEqual(actions.slice(9, 17));
		}
		for (const strength of [-1, 1.01, Number.NaN])
			expect(() => scaledLiquifyActions({ actions, strength })).toThrow(
				"strength"
			);
	});
	it("rejects malformed emitter positions, partial scenes and non-unit orientations", () => {
		const { bytes, nodes } = fixture();
		const scene = readHeartRig({ nodes, bytes });
		expect(scene.pool).toHaveLength(17);
		expect(scene.offsets[0]).toEqual([3, 0, 0]);
		expect(scene.directions[1]).toEqual([6, 0, 0]);
		expect(() => readHeartRig({ nodes, bytes: bytes.subarray(1) })).toThrow(
			"Incomplete"
		);
		expect(() => readHeartRig({ nodes, bytes: bytes.subarray(0, -1) })).toThrow(
			"field count"
		);
		expect(() =>
			readHeartRig({ nodes, bytes: Buffer.concat([bytes, bytes]) })
		).toThrow("field count");
		bytes.writeFloatLE(Number.NaN, 24);
		expect(() => readHeartRig({ nodes, bytes })).toThrow("scene value");
		bytes.writeFloatLE(0.5, 24);
		expect(() => readHeartRig({ nodes, bytes })).toThrow("scene transform");
		bytes.writeFloatLE(0, 24);
		nodes.get(15)?.position.fill(100);
		expect(() => readHeartRig({ nodes, bytes })).toThrow("emitter position");
		nodes.clear();
		expect(() => readHeartRig({ nodes, bytes })).toThrow("hierarchy");
	});
	it("emits in authored slot order on fixed ticks, with the previous pose and recycled roll", () => {
		const draw = heartEmitter({ ...canvas, rig });
		const counts: number[] = [];
		for (let t = 0; t < 8; t++) {
			const shots = draw({ sample: pose({ x: t * 2 }), seconds: t / 60 });
			counts.push(shots.length);
			if (t === 1) {
				const [first] = shots;
				expect(first.id).toBe(16);
				expect(first.position[0]).toBeCloseTo(-3 + first.velocity[0]);
				expect(Math.hypot(...first.velocity)).toBeCloseTo(1.17);
				expect(first.axes[0][1]).toBeGreaterThan(0.55);
			}
			if (t === 6)
				expect(shots.slice(0, 2).map(({ id }) => id)).toEqual([12, 13]);
			if (t === 7) expect(shots.at(-1)?.opacity).toBeCloseTo(0.6);
		}
		expect(counts).toEqual([0, 1, 1, 2, 2, 3, 5, 6]);
	});
	it("does not fire early when no face was present during startup", () => {
		const draw = heartEmitter({ ...canvas, rig });
		for (let t = 0; t < 8; t++)
			expect(draw({ sample: null, seconds: t / 24 })).toEqual([]);
		for (let t = 8; t < 10; t++)
			expect(draw({ sample: pose(), seconds: t / 24 })).toEqual([]);
		expect(draw({ sample: pose(), seconds: 10 / 24 })).toHaveLength(1);
	});
	it("finishes in-flight sprites after face loss and restarts deterministically on rewind", () => {
		const draw = heartEmitter({ ...canvas, rig });
		const sample = pose();
		expect(draw({ sample, seconds: 0 })).toEqual([]);
		const first = JSON.stringify(draw({ sample, seconds: 1 / 30 }));
		for (let i = 2; i <= 18; i++) {
			const shots = draw({ sample: null, seconds: i / 30 });
			if (i === 2) expect(shots[0].opacity).toBeCloseTo(14 / 15);
			if (i === 18) expect(shots).toEqual([]);
		}
		expect(draw({ sample, seconds: 0 })).toEqual([]);
		expect(JSON.stringify(draw({ sample, seconds: 1 / 24 }))).toBe(first);
		expect(() => draw({ sample, seconds: -0.1 })).toThrow("timeline");
	});
	it("keeps the reusable particle and draw buffers bounded over long runs", () => {
		const draw = heartEmitter({ ...canvas, rig });
		for (let n = 0; n < 600; n++) {
			const shots = draw({ sample: pose(), seconds: n / 24 });
			expect(shots.length).toBeLessThanOrEqual(maxHearts);
			expect(new Set(shots.map(({ id }) => id)).size).toBe(shots.length);
		}
		const graph = layerGraph(canvas);
		const update = heartMaterial({
			graph,
			rig,
			...canvas,
			original: 0,
			art: -1,
		});
		expect(graph.passes[0].mesh?.indices).toBe((maxHearts + 1) * 6);
		update({ sample: pose(), seconds: 0 });
		const t = { seconds: 0, duration: 3, time: 0 };
		const blank = graph.timing(t);
		update({ sample: pose(), seconds: 1 / 24 });
		expect(graph.timing(t)).not.toEqual(blank);
		update({ sample: null, seconds: 0 });
		expect(graph.timing(t)).toEqual(blank);
	});
});
