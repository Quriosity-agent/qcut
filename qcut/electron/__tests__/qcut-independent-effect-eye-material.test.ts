// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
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
		expect(hearts.update({ seconds: 2, sample: null })).toBeCloseTo(0.95);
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
