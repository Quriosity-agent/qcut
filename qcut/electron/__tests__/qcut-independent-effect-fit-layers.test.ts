// @vitest-environment node
import { describe, it, expect } from "vitest";
import { CAMERA_BYTES } from "../qcut-independent-effect/effect-landmarks.js";
import { fitSurface } from "../qcut-independent-effect/fitting-stream.js";
import { meshLayout } from "../qcut-independent-effect/tint-surface.js";
import {
	decodeFitCamera,
	decodeFitCrowd,
} from "../qcut-independent-effect/face-fit-camera.js";
import {
	fittedLayersGraph,
	fittedPlacements,
} from "../qcut-independent-effect/face-fit-layers.js";
import { FITTED_LAYERS } from "../qcut-independent-effect/face-fit-layers-presets.js";

function surface() {
	const bytes = Buffer.alloc(
		CAMERA_BYTES + fitSurface.width * fitSurface.height * 4
	);
	bytes.writeFloatLE(1);
	for (const [i, n] of [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -16].entries())
		bytes.writeFloatLE(n, (216 + i) * 4);
	for (let i = CAMERA_BYTES + 12; i < bytes.length; i += 16)
		bytes.writeFloatLE(8, i);
	return bytes;
}

function rig() {
	const node = ({ parent }: { parent: number }) => ({
		parent,
		position: Float32Array.of(0, 1, 1),
		rotation: Float32Array.of(0, 0, 0, 1),
		scale: Float32Array.of(3, 3, 1),
	});
	return new Map([
		[9, node({ parent: 8 })],
		[12, node({ parent: 13 })],
	]);
}

describe("tracked face paint and animated planes", () => {
	it("keeps three fitted subjects and allows up to five mask slots", () => {
		const fitted = surface();
		const mask = Buffer.alloc(meshLayout({ crowd: true }).packetBytes);
		mask.writeFloatLE(4);
		const pose = fitted.subarray(0, CAMERA_BYTES);
		const vertices = fitted.subarray(CAMERA_BYTES);
		const bytes = Buffer.concat([
			pose,
			pose,
			pose,
			vertices,
			Buffer.alloc(vertices.length),
			vertices,
			mask,
		]);
		const frame = decodeFitCrowd({ bytes });
		expect(frame?.peers).toHaveLength(2);
		expect(frame?.peers?.[0].fitted).toBeUndefined();
		expect(frame?.peers?.[1].fitted?.positions).toEqual(vertices);
		expect(frame?.maskSurface?.length).toBe(mask.length - 4);
		bytes.writeFloatLE(2, bytes.length - mask.length);
		expect(() => decodeFitCrowd({ bytes })).toThrow(/masks/);
		expect(() => decodeFitCrowd({ bytes: bytes.subarray(1) })).toThrow(
			/packet/
		);
		expect(decodeFitCrowd({ bytes: bytes.fill(0) })).toBeNull();
	});
	it("preserves a valid pose during a missing fit and clears both on loss", () => {
		const bytes = surface();
		expect(decodeFitCamera({ bytes })?.fitted?.positions.readFloatLE(12)).toBe(
			8
		);
		bytes.fill(0, CAMERA_BYTES);
		const camera = decodeFitCamera({ bytes });
		expect(camera?.camera?.[11]).toBe(-16);
		expect(camera?.fitted).toBeUndefined();
		bytes.fill(0);
		expect(decodeFitCamera({ bytes })).toBeNull();
	});
	it("rejects invalid surfaces, sizes, and unpaired payloads", () => {
		const bytes = surface();
		expect(() => decodeFitCamera({ bytes: bytes.subarray(1) })).toThrow(
			/packet/
		);
		bytes.writeFloatLE(0, CAMERA_BYTES + 12);
		expect(() => decodeFitCamera({ bytes })).toThrow(/projection/);
		bytes.fill(0, 0, CAMERA_BYTES);
		expect(() => decodeFitCamera({ bytes })).toThrow(/Orphaned/);
	});
	it("keeps the authored second scale independent of the size slider", () => {
		const scene = rig();
		for (const size of [0, 0.5, 1]) {
			const [spark, heart] = fittedPlacements({ scene, size });
			expect(spark.scale).toEqual([3.5 + size * 1.429, 3.5 + size * 1.429]);
			expect(heart.scale).toEqual([3, 3]);
			expect(heart.space).toBe("roll");
		}
		scene.get(9)!.parent = 13;
		expect(() => fittedPlacements({ scene, size: 1 })).toThrow(/hierarchy/);
	});
	it("uses the pinned 16 fps strips and keeps each pass connected", () => {
		const [profile] = FITTED_LAYERS;
		expect(
			profile.streams.map(({ fps, strips }) => [fps, strips[0].frames])
		).toEqual([
			[16, 64],
			[16, 25],
		]);
		expect(profile.vip).toBe(true);
		const { graph, update } = fittedLayersGraph({
			width: 480,
			height: 640,
			values: [0.2, 0.3, 0.4, 0.5],
			assets: {
				scene: rig(),
				geometry: { points: Buffer.alloc(48), indices: Buffer.alloc(6) },
				filter: Buffer.from("void main(){gl_FragColor=vec4(1.);}"),
				images: [],
			},
		});
		const [paint, planes, filter] = graph.passes;
		expect(paint.uniforms.intensity).toBe(0.5);
		expect(planes.inputs.paint).toBe(1);
		expect(planes.uniforms.color).toBe(0.4);
		expect(filter.inputs.inputImageTexture).toBe(2);
		expect(filter.uniforms.intensity).toBe(0.2);
		const frame = { seconds: 0, duration: 1, time: 0 };
		const blank = graph.timing(frame);
		update({ sample: decodeFitCamera({ bytes: surface() }) });
		expect(graph.timing(frame)).not.toEqual(blank);
		update({ sample: null });
		expect(graph.timing(frame)).toEqual(blank);
	});
});
