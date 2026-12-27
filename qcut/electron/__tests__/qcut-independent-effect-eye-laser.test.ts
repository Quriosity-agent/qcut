import { describe, expect, it, vi } from "vitest";
import {
	heartDepths,
	laserMotion,
} from "../qcut-independent-effect/eye-laser-motion.js";
import { laserMaterial } from "../qcut-independent-effect/eye-laser.js";
import { LASER_EYES } from "../qcut-independent-effect/eye-laser-presets.js";
import { eyeControls } from "../qcut-independent-effect/eye-material.js";
import { EYE_PROFILES } from "../qcut-independent-effect/eye-presets.js";
import { decodeMeshPose } from "../qcut-independent-effect/focus-stream.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { meshLayout } from "../qcut-independent-effect/tint-surface.js";

vi.mock("../qcut-independent-effect/face-surface.js", () => ({
	rigidSurface: () => ({
		points: Buffer.alloc(48),
		indices: Buffer.from(new Uint16Array([0, 1, 2]).buffer),
	}),
}));

const canvas = { width: 480, height: 640 };
function pose({
	left = 2,
	right = 2,
	depth = -60,
}: {
	left?: number;
	right?: number;
	depth?: number;
} = {}) {
	const points = Array.from({ length: 174 }, (_, i) => {
		const j = i % 87;
		const opening = i < 87 ? left * 1.0015 : right * 0.999;
		return { x: 100, y: j >= 4 && j < 8 ? opening * 6.4 : 0 };
	});
	const landmarks = Array.from({ length: 106 }, () => ({ x: 0, y: 0 }));
	landmarks[43] = { x: 96, y: 160 };
	landmarks[78] = { x: 240, y: 320 };
	landmarks[79] = { x: 384, y: 240 };
	return {
		points,
		landmarks,
		camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, depth],
	};
}

describe("laser eye controls", () => {
	it("registers both pinned packages with distinct animation controls", () => {
		const [hearts, streak] = LASER_EYES;
		expect(EYE_PROFILES.filter((p) => p.layout === "laser")).toEqual([
			hearts,
			streak,
		]);
		expect(hearts.name).toBe("镭射眼 I");
		expect(streak.name).toBe("镭射眼 II");
		expect(hearts.surfaces[0]).toEqual(streak.surfaces[0]);
		expect(hearts.packageHash).not.toBe(streak.packageHash);
		expect(hearts.extraControls[1].key).toBe("effects_adjust_speed");
		for (const profile of LASER_EYES) {
			expect(profile.requiresMatte).toBe(false);
			expect(profile.images).toHaveLength(4);
			expect(profile.shaders).toHaveLength(6);
			for (const asset of [
				profile.script,
				profile.mesh,
				profile.dependencies[0],
				profile.surfaces[0],
				...profile.images,
				...profile.shaders,
			]) {
				expect(asset.sha256).toMatch(/^[\da-f]{64}$/);
				expect(asset.size).toBeGreaterThan(0);
			}
		}
	});
	it("preserves scene controls when only some slider values are provided", () => {
		const [hearts, streak] = LASER_EYES;
		expect(eyeControls({ profile: hearts, values: [] })).toEqual([
			0.704, 1, 0.903, 0.51,
		]);
		expect(eyeControls({ profile: streak, values: [undefined, 0] })).toEqual([
			0.701, 0, 0.62,
		]);
		expect(eyeControls({ profile: hearts, values: [1, 0, 0, 0] })).toEqual([
			1, 0, 0, 0,
		]);
		expect(() =>
			eyeControls({ profile: hearts, values: [Number.NaN] })
		).toThrow(/control/);
	});
	it("retains the primary landmarks after decoding the entire eye surface", () => {
		const { packetBytes } = meshLayout({ eyes: true });
		const bytes = Buffer.alloc(packetBytes + 228 * 4);
		bytes.writeFloatLE(2, 0);
		bytes.writeFloatLE(67.5, 4);
		bytes.writeFloatLE(1, packetBytes);
		bytes.writeFloatLE(83.5, packetBytes + 4);
		bytes.writeFloatLE(-52, bytes.length - 4);
		const sample = decodeMeshPose({ bytes, eyes: true });
		expect(sample?.points).toHaveLength(348);
		expect(sample?.points[0].x).toBe(67.5);
		expect(sample?.landmarks).toHaveLength(106);
		expect(sample?.landmarks?.[0].x).toBe(83.5);
		expect(sample?.camera?.at(-1)).toBe(-52);
	});
});

describe("projected laser eyes", () => {
	it("advances per detection, wraps rather than carrying overshoot, and reverses on backward seeks", () => {
		const step = heartDepths({ speed: 1 });
		expect(step({ seconds: 0 })[0]).toBeCloseTo(1.8);
		expect(step({ seconds: 0 })[0]).toBeCloseTo(3.6);
		expect(step({ seconds: 1, present: false })[0]).toBeCloseTo(3.6);
		expect(step({ seconds: 0.2 })[0]).toBeCloseTo(1.8);
		const depths = heartDepths({ speed: 1 });
		for (let i = 0; i < 3; i++) depths({ seconds: i });
		expect(depths({ seconds: 3 })[24]).toBe(0);
		expect(depths({ seconds: 2 })[24]).toBe(150);
		expect(heartDepths({ speed: 0 })({ seconds: 3 })[24]).toBe(144);
	});
	it("uses the bridge and both inner eye corners in bottom-up coordinates", () => {
		const step = laserMotion({ ...canvas, speed: 0.5 });
		const state = step({ sample: pose(), seconds: 0 });
		expect(state.center[0]).toBeCloseTo(0.5);
		expect(state.center[1]).toBeCloseTo(0.625);
		expect(state.beams[12]).toBeCloseTo((3.12 * 32) / 9);
		expect(state.beams[28]).toBeCloseTo((-3.08 * 32) / 9);
		expect(state.sprites).toHaveLength(600);
		expect(state.sprites[11]).toBeCloseTo(55.6);
		expect(state.sprites[23]).toBeCloseTo(49.6);
	});
	it("hides each eye independently and preserves the previous transform across detection gaps", () => {
		const step = laserMotion({ ...canvas, speed: 0.5 });
		const initial = step({
			sample: pose({ left: 0.5, right: 0.8 }),
			seconds: 0,
		});
		expect(initial.beams[0]).toBeGreaterThan(0);
		expect(initial.beams[16]).toBe(0);
		const absent = step({ sample: null, seconds: 0.2 });
		expect(absent.beams[0]).toBe(0);
		expect(
			absent.sprites.every((x, i) => (i % 12 === 11 ? x === 1 : true))
		).toBe(true);
		const recovered = step({
			sample: pose({ left: 0.5, right: 0.2 }),
			seconds: 0.3,
		});
		expect(recovered.beams[0]).toBe(0);
		expect(recovered.beams[16]).toBeGreaterThan(0);
		expect(recovered.sprites[311]).toBeCloseTo(54.7);
	});
	it("keeps one beam and an independently flickering line for the second variant", () => {
		function sampleSequence() {
			const step = laserMotion(canvas);
			return Array.from({ length: 12 }, (_, i) =>
				step({ sample: pose(), seconds: i / 24 })
			);
		}
		const sequence = sampleSequence();
		expect(sequence[0].beams[0]).toBeGreaterThan(0);
		expect(sequence[0].beams[16]).toBe(0);
		expect(sequence[0].sprites).toHaveLength(12);
		const visible = sequence.map((s) => s.sprites[0] !== 0);
		expect(visible).toContain(false);
		expect([0, 4, 5, 8, 9].every((i) => visible[i])).toBe(true);
		expect(sampleSequence()).toEqual(sequence);
	});
	it("rejects incomplete tracking data", () => {
		const update = laserMotion(canvas);
		expect(() => update({ seconds: 0, sample: { points: [] } })).toThrow(
			/pose/
		);
		expect(() =>
			update({ seconds: 0, sample: { ...pose(), landmarks: [] } })
		).toThrow(/pose/);
	});
});

describe("laser eye render graph", () => {
	it.each(
		LASER_EYES
	)("routes the two surface masks and four blur passes for $name", (profile) => {
		const graph = layerGraph(canvas);
		const paired = profile.laserStyle === "hearts";
		const settings = {
			...canvas,
			graph,
			style: profile.laserStyle,
			controls: eyeControls({ profile, values: [] }),
			geometry: { points: Buffer.alloc(48), indices: Buffer.alloc(6) },
			shaders: Array.from({ length: 6 }, () =>
				Buffer.from("void main(){gl_FragColor=vec4(1.);}")
			),
			cylinder: Buffer.alloc(1),
		};
		expect(() => laserMaterial({ ...settings, cylinder: undefined })).toThrow(
			/Incomplete/
		);
		expect(() => laserMaterial({ ...settings, shaders: [] })).toThrow(
			/Incomplete/
		);
		expect(() => laserMaterial({ ...settings, controls: [] })).toThrow(
			/Incomplete/
		);
		const scene = laserMaterial(settings);
		expect(scene.output).toBe(10);
		expect(graph.passes[0].mesh?.vertices).toBe(paired ? 6 : 3);
		expect(graph.passes[1].mesh?.vertices).toBe(paired ? 200 : 4);
		expect(
			graph.passes.slice(2, 4).map((p) => p.inputs.sucaiImageTexture)
		).toEqual([-2, -3]);
		expect(graph.passes.slice(4, 8).map((p) => p.uniforms.angle)).toEqual([
			0, 90, 90, 90,
		]);
		expect(graph.passes[4]).toMatchObject({ width: 192, height: 256 });
		expect(graph.passes[9].inputs).toMatchObject({
			humanTex: 0,
			eyeTex: 9,
			filterTex: -4,
			sucai1Tex: 2,
			sucai2Tex: 3,
			sucai3Tex: 4,
		});
		const time = { seconds: 0, duration: 2, time: 0 };
		scene.update({ sample: pose(), seconds: 0 });
		const active = graph.timing(time);
		scene.update({ sample: null, seconds: 0.25 });
		expect(graph.timing(time)).not.toEqual(active);
	});
});
