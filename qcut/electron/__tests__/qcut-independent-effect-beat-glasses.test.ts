// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	beatGlasses,
	glassesTiming,
} from "../qcut-independent-effect/beat-glasses.js";
import { BEAT_GLASSES } from "../qcut-independent-effect/beat-glasses-preset.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import type { RigNode } from "../qcut-independent-effect/scene-rig.js";
import { sceneFaces } from "../qcut-independent-effect/scene-surface.js";
import { visorGraph } from "../qcut-independent-effect/visor.js";
import { VISOR_PROFILES } from "../qcut-independent-effect/visor-preset.js";
import { sceneProjection } from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
function node({ parent, z = 0 }: { parent?: number; z?: number }): RigNode {
	return {
		parent,
		position: Float32Array.of(0, 0, z),
		rotation: Float32Array.of(0, 0, 0, 1),
		scale: Float32Array.of(1, 1, 1),
	};
}
function lighting({ visor = false }: { visor?: boolean } = {}) {
	const fields = visor
		? [
				"Cutoff",
				"AlbedoColor",
				"EmissiveColor",
				"EmissiveIntensity",
				"Metallic",
				"Roughness",
				"IBLRotation",
				"IBLExposure",
				"Intensity",
			]
		: [
				"ShadowColor",
				"SpecularColor",
				"RimColor",
				"RampThreshold",
				"RampSmooth",
				"SpecularShininess",
				"SpecularSmooth",
				"RimThreshold",
				"RimSmooth",
			];
	return Buffer.concat(
		fields.map((field) => {
			const name = "u_" + field;
			const color = field.endsWith("Color");
			const data = Buffer.alloc(2 + name.length + (color ? 24 : 16));
			data.writeUInt16LE(name.length);
			data.write(name, 2);
			const offset = 2 + name.length;
			data.writeUInt32LE(color ? 8 : 5, offset + 4);
			if (color) {
				for (let i = 0; i < 4; i++)
					data.writeFloatLE((i + 1) * 0.25, offset + 8 + i * 4);
			} else data.writeDoubleLE(0.25, offset + 8);
			return data;
		})
	);
}
function fixture({ values = [] }: { values?: number[] } = {}) {
	const graph = layerGraph(canvas);
	const nodes = new Map<number, RigNode>([
		[4, node({ z: 40 })],
		[6, node({})],
		[7, node({})],
		[8, node({ parent: 7 })],
		[11, node({ parent: 7 })],
		[19, node({ parent: 6, z: 35 })],
	]);
	const shader = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
	const options = {
		graph,
		...canvas,
		nodes,
		values,
		frameRate: 4,
		geometry: { ...sceneFaces({ count: 3 }), depthWriteIndices: 6 },
		vertex: "vertex",
		lens: [1, 1],
		sample: () => new Float32Array(36),
		materials: [lighting(), shader, shader],
	};
	return { graph, options };
}
const pose = { points: [], camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -52] };

describe("animated glasses", () => {
	it("pins the three separate surfaces and the split 16 fps strips to the original face camera", () => {
		const [profile] = BEAT_GLASSES;
		expect(sceneProjection({ profile })).toBeUndefined();
		expect(profile.sceneCamera).toBe("base");
		expect(profile.meshes).toHaveLength(3);
		expect(profile.nodes).toHaveLength(3);
		expect(
			profile.streams.map(
				({ fps, strips: [{ frames, height, startIndex }] }) => [
					fps,
					frames,
					height,
					startIndex ?? 0,
				]
			)
		).toEqual([
			[16, 15, 300, 10],
			[16, 10, 158, 25],
			[16, 35, 193, 0],
		]);
	});
	it("advances caption time independently from the 25 fps lens atlas", () => {
		const timeline = Array.from({ length: 8 }, (_, i) =>
			glassesTiming({ seconds: i / 4, frameRate: 4 })
		);
		expect(timeline.map(({ tile }) => tile)).toEqual([
			0, 6, 12, 2, 9, 15, 5, 11,
		]);
		expect(timeline.map(({ indices }) => indices[2])).toEqual([
			0, 8, 12, 16, 20, 24, 28, 32,
		]);
		expect(timeline.map(({ strip }) => strip)).toEqual([
			0, 0, 0, 1, 1, 1, -1, -1,
		]);
		expect(timeline[0].opacity).toBeCloseTo(0.42936745);
		expect(timeline[1].opacity).toBe(1);
		expect(glassesTiming({ seconds: 14 / 16, frameRate: 16 }).indices).toEqual([
			0, 0, 15,
		]);
		expect(glassesTiming({ seconds: 34 / 16, frameRate: 16 }).indices).toEqual([
			0, 0, 0,
		]);
		for (const args of [
			{ seconds: -1, frameRate: 24 },
			{ seconds: 0, frameRate: 0 },
			{ seconds: NaN, frameRate: 24 },
		])
			expect(() => glassesTiming(args)).toThrow(RangeError);
	});
	it("draws the label independently on a transparent layer and clears camera rows on loss", () => {
		const { graph, options } = fixture();
		const update = beatGlasses(options);
		expect(graph.passes).toHaveLength(3);
		expect(graph.passes[0].mesh).toMatchObject({
			depthWriteIndices: 6,
			indices: 18,
		});
		expect(graph.passes[0].source).toContain("pixel*=pixel");
		expect(graph.passes[1].inputs).toEqual({ art0: -4, art1: -5, art2: -6 });
		expect(graph.passes[2].inputs).toEqual({
			u_EdgeBloom: 1,
			u_SrcTex: 0,
			u_InputTex: 2,
		});
		expect(graph.passes[2].uniforms).toMatchObject({ stron: 0.8 });
		expect(update({ sample: pose, seconds: 0.25 })).toEqual([8, 0, 8]);
		const time = { seconds: 0.25, time: 0.25, duration: 3 };
		const first = graph.timing(time);
		expect(first.readFloatLE(12)).toBe(6);
		update({ sample: null, seconds: 0.25 });
		const lost = graph.timing(time);
		expect(lost.readFloatLE(12)).toBe(-1);
		const start = 32 * 3 + 36 * 4;
		expect(first.subarray(start, start + 72)).not.toEqual(Buffer.alloc(72));
		expect(lost.subarray(start, start + 72)).toEqual(Buffer.alloc(72));
		expect(lost.subarray(start + 72)).toEqual(first.subarray(start + 72));
		expect(lost.subarray(start + 72)).not.toEqual(Buffer.alloc(36));
	});
	it("distinguishes missing event initialization, explicit defaults and both slider endpoints", () => {
		const samples = [[], [1, 0.6], [0, 0], [1, 1]].map((values) => {
			const { graph, options } = fixture({ values });
			beatGlasses(options)({ sample: null, seconds: 0 });
			return {
				uniform: graph.passes[2].uniforms.stron,
				packet: graph
					.timing({ seconds: 0, time: 0, duration: 3 })
					.toString("hex"),
			};
		});
		expect(samples.map(({ uniform }) => uniform)).toEqual([0.8, 1, 0, 1]);
		expect(new Set(samples.map(({ packet }) => packet)).size).toBe(4);
	});
	it("fails before drawing if a material or the label camera is unavailable", () => {
		const { options } = fixture();
		expect(() => beatGlasses({ ...options, materials: [] })).toThrow(
			"materials"
		);
		options.nodes.clear();
		expect(() => beatGlasses(options)).toThrow("scene transform");
	});
});

describe("emissive visor", () => {
	function visor({
		values = [],
		material = lighting({ visor: true }),
	}: {
		values?: number[];
		material?: Buffer;
	} = {}) {
		const { graph, options } = fixture({ values });
		const shader = options.materials[1];
		visorGraph({
			...options,
			geometry: sceneFaces({ count: 1 }),
			sample: () => new Float32Array(12),
			materials: [material, shader, shader],
		});
		return graph;
	}
	it("uses a single anchored mesh and preserves independent albedo and emissive controls", () => {
		const [profile] = VISOR_PROFILES;
		expect(sceneProjection({ profile })).toBeUndefined();
		expect(profile.nodes).toEqual([10]);
		expect(profile.meshes).toHaveLength(1);
		expect(profile.images).toHaveLength(4);
		expect(profile.streams).toHaveLength(0);
		const graph = visor();
		expect(graph.passes).toHaveLength(2);
		const [surface, composite] = graph.passes;
		expect(surface.depthClear).toBe("transparent");
		expect(surface.inputs).toEqual({
			attributesImage: -1,
			u_RadianceTex: -2,
			u_IrradianceTex: -3,
			u_AlbedoTexture: -4,
			u_EmissiveTexture: -5,
		});
		expect(surface.uniforms).toMatchObject({
			cok: 1,
			u_EmissiveIntensity: 0.25,
			u_AlbedoColor: [0.25, 0.5, 0.75, 1],
		});
		expect(surface.mesh).not.toHaveProperty("depthWriteIndices");
		expect(composite.inputs).toEqual({ inputImageTexture: 0, _MainTex: 1 });
		expect(graph.timing({ seconds: 0, time: 0, duration: 1 })).toHaveLength(
			2 * 32 + 12 * 4
		);
	});
	it("passes the full hue interval without snapping intermediate colors to a default", () => {
		for (const color of [0, 0.37, 1])
			expect(visor({ values: [color] }).passes[0].uniforms.cok).toBe(color);
	});
	it("rejects incomplete or non-finite lighting data", () => {
		expect(() => visor({ material: Buffer.alloc(0) })).toThrow("lighting");
		const material = lighting({ visor: true });
		material.writeDoubleLE(NaN, 2 + "u_Cutoff".length + 8);
		expect(() => visor({ material })).toThrow("lighting");
	});
});
