// @vitest-environment node
import { describe, expect, it } from "vitest";
import { flashMotion } from "../qcut-independent-effect/eye-flash.js";
import {
	heartFrame,
	heartMaterial,
	heartPlanes,
} from "../qcut-independent-effect/eye-planes.js";
import {
	decodeMesh,
	decodeMeshPose,
} from "../qcut-independent-effect/focus-stream.js";
import {
	faceGeometry,
	surfacePacket,
	eyeSurface,
} from "../qcut-independent-effect/tint-surface.js";
import { buildEyeMaterial } from "../qcut-independent-effect/eye-material.js";
import { EYE_PROFILES } from "../qcut-independent-effect/eye-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function mesh() {
	const bytes = Buffer.alloc(24000);
	bytes.write("6e587acf18000000", 0, "hex");
	bytes.writeUInt32LE(5220, 8);
	bytes.writeFloatLE(0.25, 24);
	bytes.writeFloatLE(0.75, 28);
	bytes.write("5f2c286b16000000", 21100, "hex");
	bytes.writeUInt32LE(1002, 21108);
	bytes.writeUInt16LE(173, 21112);
	return bytes;
}
function frame({ faces }: { faces: number }) {
	const bytes = Buffer.alloc(1741 * 4);
	bytes.writeFloatLE(faces);
	for (let i = 0; i < faces * 348; i++) bytes.writeFloatLE(i + 0.25, 4 + i * 4);
	return bytes;
}

describe("tracked eye materials", () => {
	it("retains the native preroll boundary at 24 fps", () => {
		const step = flashMotion({ width: 1080, height: 1920 });
		const values = Array.from(
			{ length: 14 },
			(_, i) => step({ seconds: i / 24, sample: null }).alpha
		);
		expect(values.slice(10)).toEqual([1, 1, 1, 0.5]);
	});
	it("uses the last visible local depth for winks and resets it on backward seeks", () => {
		const motion = flashMotion({ width: 1080, height: 1920 });
		const points = Array.from({ length: 174 }, (_, i) => {
			const j = i % 87,
				top = j >= 4 && j < 8;
			const gap = i < 87 ? 1.8 : 1.2;
			return { x: 500, y: (top ? gap * 19.2 : 0) * (i < 87 ? 1.0015 : 0.999) };
		});
		const pose = (depth: number) => ({
			camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, depth],
			points,
		});
		expect(motion({ seconds: 0, sample: pose(-32) })).toMatchObject({
			left: false,
			right: true,
		});
		expect(motion({ seconds: 0.1, sample: null }).planes).toEqual(
			Array(18).fill(0)
		);
		expect(motion({ seconds: 0.2, sample: pose(-95) })).toMatchObject({
			left: true,
			right: true,
		});
		expect(motion({ seconds: 0.3, sample: pose(-95) })).toMatchObject({
			left: false,
			right: false,
		});
		expect(motion({ seconds: 0, sample: pose(-32) })).toMatchObject({
			left: false,
			right: true,
		});
		expect(() => motion({ seconds: 0.2, sample: { points } })).toThrow();
	});
	it("keeps a local flicker stream and stops blinking brightness after 2.5 seconds", () => {
		const motion = flashMotion({ width: 480, height: 640 });
		const times = [0, 0.02, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2.51, 5];
		const sample = () =>
			times.map((seconds) => motion({ seconds, sample: null }).alpha);
		const expected = [0.5, 0.5, 0.5, 1, 0.5, 1, 0.5, 0.5, 1, 1, 1];
		expect(sample()).toEqual(expected);
		expect(sample()).toEqual(expected);
	});
	it("quantizes the input timestamp before retiming long animation loops", () => {
		expect(
			[2367, 2368, 2369, 2943, 2944, 2945].map((frame) =>
				heartFrame({ seconds: frame / 24, speed: 0.3 })
			)
		).toEqual([5, 5, 6, 4, 4, 5]);
	});
	it("uses two camera offsets and fully clears the projection on face loss", () => {
		const screen = { width: 1080, height: 1920 };
		const sample = {
			points: Array.from({ length: 106 }, () => ({ x: 0, y: 0 })),
			camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -40],
		};
		const rows = heartPlanes({ ...screen, sample, size: 0.2 });
		expect(rows).toHaveLength(18);
		expect(rows.every(Number.isFinite)).toBe(true);
		expect(rows.slice(0, 9)).not.toEqual(rows.slice(9));
		expect(heartPlanes({ ...screen, sample: null, size: 0 })).toEqual(
			Array(18).fill(0)
		);
	});
	it.each([
		[0, 0, 0.5],
		[0.05, 0.2, 0.5],
		[0.5, 2, 0.5],
		[1, 2, 1],
	])("maps heart range %f to gain and radius independently", (range, gain, radius) => {
		const screen = { width: 1080, height: 1920 };
		const graph = layerGraph(screen);
		const shaders = Array.from({ length: 4 }, () =>
			Buffer.from("varying vec2 uv0;void main(){gl_FragColor=vec4(uv0,0.,1.);}")
		);
		const hearts = heartMaterial({
			...screen,
			graph,
			shaders,
			controls: [0.15, 0.2, range, 0.3, 0.7],
		});
		expect(hearts.update({ seconds: 2, sample: null })).toBe(0);
		expect(graph.passes[1].uniforms.u_BlurStrength).toBe(radius);
		expect(graph.passes[hearts.output - 1].uniforms).toMatchObject({
			u_Strength: [1, gain, expect.closeTo(0.35 * gain)],
			u_Filter: 0.7,
		});
	});
	it("preserves subpixel positions and clears the full inactive tail", () => {
		expect(decodeMesh({ eyes: true, bytes: frame({ faces: 0 }) })).toBeNull();
		for (const faces of [1, 2, 5]) {
			const bytes = frame({ faces });
			const sample = decodeMesh({ bytes, eyes: true });
			if (!sample) throw new Error("Missing eye sample");
			expect(sample.points).toHaveLength(faces * 174);
			const packet = surfacePacket({ sample, eyes: true });
			expect(packet.length).toBe(eyeSurface.width * 4);
			expect(packet.equals(bytes.subarray(4))).toBe(true);
		}
	});
	it("rejects mismatched protocols, stale slots and excessive offsets", () => {
		const bytes = frame({ faces: 2 });
		expect(() => decodeMesh({ bytes })).toThrow();
		expect(() => decodeMeshPose({ bytes, eyes: true })).toThrow();
		expect(() =>
			decodeMesh({ bytes: bytes.subarray(4), eyes: true })
		).toThrow();
		for (const count of [0, 1, 6, -1, 0.5, Number.NaN]) {
			bytes.writeFloatLE(count);
			expect(() => decodeMesh({ bytes, eyes: true })).toThrow();
		}
		bytes.writeFloatLE(2);
		bytes.writeFloatLE(65537, 4);
		expect(() => decodeMesh({ bytes, eyes: true })).toThrow();
		expect(() =>
			surfacePacket({ sample: { points: [] }, eyes: true })
		).toThrow();
	});
	it("draws a distinct indexed patch for each face without crossing UV slots", () => {
		const bytes = mesh();
		const { indices, points } = faceGeometry({ bytes, eyes: true });
		expect(points.length).toBe(174 * 5 * 16);
		expect(points.readFloatLE(8)).toBe(0.25);
		expect(points.readFloatLE(12)).toBe(0.75);
		expect(indices.length).toBe(1002 * 5 * 2);
		for (let slot = 0; slot < 5; slot++)
			expect(indices.readUInt16LE(slot * 2004)).toBe(slot * 174 + 173);
		expect(() => faceGeometry({ bytes })).toThrow();
		bytes.writeUInt16LE(174, 21112);
		expect(() => faceGeometry({ bytes, eyes: true })).toThrow();
		bytes.writeUInt16LE(0, 21112);
		bytes.writeFloatLE(Number.NaN, 24 + 174 * 20);
		expect(() => faceGeometry({ bytes, eyes: true })).toThrow();
	});
	it("keeps the source mask and both stages of the half-size glow chain", () => {
		const profile = EYE_PROFILES.find((p) => p.layout === "glow");
		if (!profile) throw new Error("Missing eye glow");
		const graph = layerGraph({ width: 1080, height: 1920 });
		const geometry = faceGeometry({ bytes: mesh(), eyes: true });
		const shaders = Array.from({ length: 3 }, () =>
			Buffer.from(
				"varying vec2 sucaiTexCoord; void main(){gl_FragColor=vec4(sucaiTexCoord,0.,1.);}"
			)
		);
		const output = buildEyeMaterial({
			profile,
			width: 1080,
			height: 1920,
			geometry,
			shaders,
			values: [0.5, 0, 0.8],
			graph,
		});
		expect(output).toBe(6);
		expect(graph.passes[0]).toMatchObject({
			width: 540,
			height: 960,
			mesh: { vertices: 870, indices: 5010 },
		});
		expect(graph.passes.slice(1, 5).map((p) => p.uniforms.u_Strength)).toEqual([
			1, 5, 1, 4,
		]);
		expect(graph.passes[1].uniforms.u_BlurStrength).toBe(0);
		expect(graph.passes[5].uniforms).toMatchObject({
			u_AllStrength: 0.75,
			u_Offset: 0.8,
		});
		expect(graph.passes[5].inputs).toMatchObject({
			u_EyeInputTex: 1,
			u_Albedo: 3,
			u_EyePart: 5,
		});
	});
});
