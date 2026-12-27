import { describe, expect, it, vi } from "vitest";
import { ELECTRIC_EYES } from "../qcut-independent-effect/eye-electric-presets.js";
import {
	electricMaterial,
	electricPlanes,
} from "../qcut-independent-effect/eye-electric.js";
import { eyeControls } from "../qcut-independent-effect/eye-material.js";
import { EYE_PROFILES } from "../qcut-independent-effect/eye-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	streamIndex,
	type TextureSequence,
} from "../qcut-independent-effect/seek-stream.js";

vi.mock("../qcut-independent-effect/skinned-mesh.js", () => ({
	decodeRigidMesh: ({ bytes }: { bytes: Buffer }) => {
		const radius = bytes[0] === 2 ? 2 : 1;
		const tilt = bytes[0] === 3 ? 0.1 : 0;
		return {
			positions: Float32Array.of(-radius, 0, 1, radius, tilt, -1),
			uv: Float32Array.of(0, 0, 1, 1),
		};
	},
}));

const canvas = { width: 480, height: 640 };
const profile = ELECTRIC_EYES[0];
const eye = { x: 1.025, z: 0.55 };
const sample = { points: [], camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -60] };

function electricFrame({
	seconds,
	stream,
}: {
	seconds: number;
	stream: TextureSequence;
}) {
	const { fps, hold, strips } = stream;
	return streamIndex({ seconds, fps, hold, frames: strips[0].frames });
}
function settings() {
	return {
		...canvas,
		graph: layerGraph(canvas),
		geometry: { points: Buffer.alloc(48), indices: Buffer.alloc(6) },
		surfaces: [Buffer.from([0]), Buffer.from([0]), Buffer.from([2])],
		controls: [0.11, 0.32, 0.6, 0.8],
		shaders: Array.from({ length: 5 }, () =>
			Buffer.from("void main(){gl_FragColor=vec4(1.);}")
		),
	};
}

describe("electric eye projection", () => {
	it("registers two independent bolt strips and a separate glint animation", () => {
		expect(EYE_PROFILES.find((p) => p.layout === "electric")).toEqual(profile);
		expect(profile.name).toBe("电光眼");
		expect(profile.requiresMatte).toBe(false);
		expect(profile.streams.map((s) => s.strips[0].frames)).toEqual([
			20, 20, 28,
		]);
		expect(profile.streams.map((s) => s.fps)).toEqual([30, 30, 25]);
		expect(new Set(profile.streams.map((s) => s.strips[0].sha256)).size).toBe(
			3
		);
		expect(profile.surfaces).toHaveLength(3);
		expect(eyeControls({ profile, values: [] })).toEqual([0, 1, 0.5, 0]);
		expect(eyeControls({ profile, values: [0.25, 1, 0.25, 1] })).toEqual([
			0.25, 1, 0.25, 1,
		]);
	});
	it("loops the bolts independently while holding the transparent tail of the glint", () => {
		const frames = ({ seconds }: { seconds: number }) =>
			profile.streams.map((stream) => electricFrame({ seconds, stream }));
		expect(frames({ seconds: 0 })).toEqual([0, 0, 0]);
		expect(frames({ seconds: 0.75 })).toEqual([2, 2, 18]);
		expect(frames({ seconds: 1.25 })).toEqual([17, 17, 27]);
		// The native loop duration is float32, so the 1.5 s sample still lands on index 4.
		expect(frames({ seconds: 1.5 })).toEqual([4, 4, 27]);
		expect(frames({ seconds: 0.25 })).toEqual([7, 7, 6]);
	});
	it("projects four separate rotations around each eye with a mirrored glint", () => {
		const { bolts, eyes } = electricPlanes({ ...canvas, eye, sample });
		expect(bolts).toHaveLength(96);
		expect(bolts[8]).toBeCloseTo((-3.82259 * 32) / 9);
		expect(bolts[11]).toBeCloseTo(60 - 214.57293);
		expect(bolts[24]).toBeCloseTo((5 * 32) / 9);
		expect(bolts[36]).toBeCloseTo(0);
		expect(bolts[37]).toBeCloseTo((-5 * 8) / 3);
		expect(bolts[56]).toBeCloseTo((3.61641 * 32) / 9);
		expect(eyes).toHaveLength(18);
		expect(eyes[0]).toBeLessThan(0);
		expect(eyes[9]).toBeGreaterThan(0);
		expect(eyes[0]).toBeCloseTo(-eyes[9]);
	});
	it("collapses all beams when the tracked pose disappears", () => {
		const { bolts, eyes } = electricPlanes({ ...canvas, eye, sample: null });
		expect(eyes).toEqual(Array(18).fill(0));
		for (let i = 0; i < 8; i++)
			expect(bolts.slice(i * 12, i * 12 + 8)).toEqual(Array(8).fill(0));
		expect(() =>
			electricPlanes({ ...canvas, eye, sample: { points: [] } })
		).toThrow(/camera/);
	});
	it("joins the surface and eight beam instances before the quarter-resolution blur", () => {
		const options = settings();
		const scene = electricMaterial(options);
		const { passes } = options.graph;
		expect(scene.output).toBe(7);
		expect(passes[0].uniforms.u_Alpha).toBe(0.8);
		expect(passes[2]).toMatchObject({
			inputs: { qParticleBase: 2, _MainTex: -5, second: -6 },
			depthClear: "particles",
			mesh: { vertices: 4, indices: 6, instances: 8 },
		});
		expect(passes[3]).toMatchObject({
			width: 120,
			height: 160,
			uniforms: { angle: 0, intensity: 1 },
		});
		expect(passes[3].uniforms.blur_size).toBeCloseTo(0.98);
		expect(passes[4].uniforms).toMatchObject({ angle: 90, intensity: 2.5 });
		expect(passes[5].inputs.art).toBe(-7);
		expect(passes[6]).toMatchObject({
			inputs: {
				inputTex: 1,
				srcTex: 6,
				eyeLineTex: 5,
				srcEyeLineTex: 3,
				colTex: -4,
			},
			uniforms: { u_Index: 0.11, u_SrcStrength: 1.6 },
		});
		const timing = { seconds: 0, duration: 2, time: 0 };
		scene.update({ sample });
		const first = options.graph.timing(timing);
		scene.update({ sample: null });
		expect(options.graph.timing(timing)).not.toEqual(first);
	});
	it("rejects malformed planes, unmatched strips and incomplete controls before adding passes", () => {
		const options = settings();
		const [first, second, glint] = options.surfaces;
		expect(() =>
			electricMaterial({ ...options, surfaces: [first, second] })
		).toThrow(/Incomplete/);
		expect(() => electricMaterial({ ...options, controls: [1, 1] })).toThrow(
			/Incomplete/
		);
		expect(() =>
			electricMaterial({ ...options, surfaces: [first, glint, glint] })
		).toThrow(/Inconsistent/);
		expect(() =>
			electricMaterial({
				...options,
				surfaces: [first, second, Buffer.from([3])],
			})
		).toThrow(/plane/);
		expect(options.graph.passes).toHaveLength(0);
	});
});
