// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	footageGraph,
	isFootage,
	type FootageKind,
} from "../qcut-independent-effect/layer-footage.js";
import { deepGlow } from "../qcut-independent-effect/layer-footage-glow.js";
import { LAYER_FOOTAGE_PRESETS } from "../qcut-independent-effect/layer-footage-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	layerVideoClock,
	type LayerSession,
} from "../qcut-independent-effect/layer-session.js";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

const flat = Buffer.from(
	"uniform float u_mult; varying vec2 v_xy; void main(){}"
);
const nodes = [
	38, 45, 48, 32, 36, 333, 759, 11886, 11881, 12254, 3639, 3638, 3596, 2062,
	2042, 1949, 2936, 2806, 2808, 2809, 2811, 2840, 2841, 2842, 2843, 4283, 4293,
	4295, 4298, 4300, 4302, 4304, 3368, 4479, 4480, 4481, 4482,
];
function animation({ aspect }: { aspect: string }) {
	const fields = Object.entries({
		specify: true,
		pivot: "{0.5,0.5}",
		position: "{0.5,0.5}",
		scale: 1,
		rotation: 0,
		opacity: 1,
		cropType: 1,
		edgeType: 3,
	})
		.map(([k, v]) => "['" + k + "_" + aspect + "']=" + v)
		.join(",");
	const attributes = nodes.map(
		(id) => "['LumiAnimSeqLoadAndCrop_" + id + "-effect0']={" + fields + "}"
	);
	const keys = [
		"LumiLayer_4495-trs-blend#opacity#number",
		"LumiLayer_11886-trs-blend#opacity#number",
		"LumiGaussianBlur_25-effect1#blurIntensity#number",
		...["X", "Y"].map(
			(axis) => "LumiChromaticAberration_101-effect0#offset" + axis + "#number"
		),
		...[57, 58, 59, 60].flatMap((id) =>
			["position#vector", "opacity#number"].map(
				(key) => "LumiLayer_" + id + "-trs-blend#" + key
			)
		),
	].map((name) => "['" + name + "']={{{0,0,1,1},{0,4},{{1},{2}}}}");
	for (const [index, id] of [1144, 1127, 1128].entries()) {
		const prefix = "LumiLayer_" + id + "-trs-blend#";
		keys.push(
			"['" + prefix + "position#vector']={{{0,0,1,1},{0,3},{{50,50},{50,50}}}}",
			"['" + prefix + "p0_position#vector']={{{0,0,1,1},{0,3},{{20},{20}}}}",
			"['" +
				prefix +
				"scale#vector']={{{0.33333333,0,0.66666667,1},{" +
				index +
				".166667," +
				index +
				".666667},{{95},{30}}}}"
		);
	}
	return Buffer.from(
		"local ae_attribute={" +
			attributes.join(",") +
			"}\nlocal ae_keyframes={" +
			keys.join(",") +
			"}"
	);
}
function session({
	kind,
	aspect = "16_9",
	values = [],
	width = 320,
	height = 180,
}: {
	kind: FootageKind;
	aspect?: string;
	values?: number[];
	width?: number;
	height?: number;
}): LayerSession {
	const profile = LAYER_FOOTAGE_PRESETS.find((p) => p.kind === kind);
	if (!profile) throw new Error("Missing footage profile.");
	return {
		profile,
		width,
		height,
		values,
		signal: new AbortController().signal,
		frameRate: 24,
		data: {
			fragment: flat,
			animation: animation({ aspect }),
			kernel: null,
			kernelVertex: null,
			stages: profile.stages.map(() => flat),
			textures: profile.textures.map((_, i) => Buffer.of(i)),
		},
	};
}
function plan({ kind, ...options }: Parameters<typeof session>[0]) {
	return footageGraph({ kind, session: session({ kind, ...options }) });
}
describe("Independent footage layer compositions", () => {
	it.each(LAYER_FOOTAGE_PRESETS)("pins and orders the inputs of $name", ({
		kind,
		effectId,
	}) => {
		const { profile } = session({ kind });
		expect(isFootage(kind)).toBe(true);
		expect(
			independentEffectLibrary().effects.find((e) => e.effectId === effectId)
		).toMatchObject({
			installed: false,
			supported: false,
			requiresAlgorithm: false,
		});
		for (const pin of [
			profile.animation,
			profile.fragment,
			...(profile.stages ?? []),
			...profile.textures,
			...(profile.clips ?? []),
			...(profile.streams ?? []).flatMap(({ strips }) => [...strips]),
		]) {
			expect(pin?.sha256).toMatch(/^[a-f0-9]{64}$/);
			expect(pin?.size).toBeGreaterThan(0);
		}
		const { graph } = plan({ kind });
		expect(graph.passes.length).toBeLessThanOrEqual(48);
		for (const [index, pass] of graph.passes.entries()) {
			for (const input of Object.values(pass.inputs))
				expect(input).toBeLessThanOrEqual(index);
		}
		expect(graph.passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: graph.passes.length - 1,
		});
		expect(graph.timing({ seconds: 2, time: 1, duration: 5 })).toHaveLength(
			graph.passes.length * 32
		);
	});
	it("keeps all three card scales on the same side of the midpoint on lap 30", () => {
		const { graph, timing } = plan({ kind: "stacked-shutter" });
		if (timing.duration === undefined)
			throw new Error("Missing shutter cycle.");
		for (const [index, frame] of [2146, 2170, 2194].entries()) {
			const seconds = frame / 24;
			const time = compositionTime({
				elapsed: Math.round(seconds * 1e6) / 1e6,
				speed: 1,
				cycle: timing.duration,
			});
			const packet = graph.timing({ time, seconds, duration: 3404 / 24 });
			const scale = packet.readFloatLE((3 + index) * 32);
			expect(scale).toBeGreaterThan(0.625);
			expect(scale).toBeLessThan(0.626);
		}
	});
	it("keeps sunlit-door glow and animated blur without a plate for the three transparent layouts", () => {
		for (const aspect of ["9_16", "5.8", "4_3"]) {
			const { graph, timing, clips } = plan({
				kind: "sunlit-door",
				aspect,
				values: [0.72, 1],
			});
			expect(timing.speed).toBe(0.72);
			expect(clips).toEqual([]);
			expect(graph.passes.some(({ inputs }) => "u_glowTexture" in inputs)).toBe(
				true
			);
			expect(graph.passes.at(-2)?.inputs).toEqual({ original: 5, blurred: 8 });
			const radius = (graph.passes.length - 2) * 32;
			const at = ({ time }: { time: number }) =>
				graph.timing({ seconds: time, time, duration: 4 }).readFloatLE(radius);
			expect(at({ time: 0 })).not.toBe(at({ time: 2 }));
		}
	});
	it("uses the matching sunlit-door video in each visible layout even at zero light intensity", () => {
		for (const [aspect, file] of [
			["1_1", "1.1.mp4"],
			["16_9", "16.9.mp4"],
			["2.35_1", "2.35.mp4"],
			["3_4", "3.4.mp4"],
		]) {
			const { clips } = plan({
				kind: "sunlit-door",
				aspect,
				values: [0, 0],
			});
			expect(clips).toMatchObject([
				{ file: "AmazingFeature/resource/video/" + file, packed: true },
			]);
		}
	});
	it("does not reset the interference grain clock at the video wrap", () => {
		const { graph } = plan({ kind: "glitch-static" });
		const before = graph.timing({ seconds: 0, time: 0, duration: 5 });
		const after = graph.timing({ seconds: 3, time: 0, duration: 5 });
		expect(before.readFloatLE(64)).toBe(0);
		expect(after.readFloatLE(64)).toBeCloseTo(0.3);
		expect(graph.passes[0].uniforms.u_convertAlpha).toBe(1);
	});
	it("selects a packed angle-specific plate and holds the original for beam echoes", () => {
		const result = plan({
			kind: "rising-beams",
			aspect: "9_16",
			width: 1080,
			height: 1920,
			values: [1, 0.4, 0, 0.5],
		});
		expect(result.clips).toMatchObject([
			{ width: 720, height: 640, packed: true, keyDuration: 4 },
		]);
		for (const pass of result.graph.passes.slice(-6, -2)) {
			expect(pass.inputs.layer).toBe(0);
			expect(pass.uniforms.blend).toBe(1);
		}
	});
	it("selects matching aspect textures and buffers before decoding", () => {
		for (const [aspect, border] of [
			["1_1", "1100000.png"],
			["3_4", "34.png"],
			["9_16", "91600037.png"],
			["2.35_1", "23500000.png"],
		]) {
			const result = plan({ kind: "pearl-frame", aspect });
			expect(result.profile.textures).toHaveLength(7);
			expect(result.profile.textures[5].name).toBe(border);
			expect(result.data.textures[5]).toEqual(
				Buffer.of(
					session({ kind: "pearl-frame" }).profile.textures.findIndex(
						(p) => p.name === border
					)
				)
			);
		}
	});
	it("primes the leaf and rain clips once while allowing a fresh seek into lap two", () => {
		for (const kind of [
			"forest-glow",
			"banana-rain",
			"meadow-prelude",
		] as const) {
			const settings = plan({ kind, values: [Math.fround(0.72)] });
			const { profile } = session({ kind });
			const clip = profile.clips?.[0];
			if (!clip) throw new Error("Missing video.");
			const clock = layerVideoClock({
				clip,
				timing: settings.timing,
				frameRate: 24,
			});
			expect(clock({ seconds: 46 / 24 }).index).toBe(1);
			expect(clock({ seconds: 0 }).index).toBe(0);
			expect(clock({ seconds: 46 / 24 }).index).toBe(1);
		}
	});
	it("keeps caustic and rough-edge buffers nonempty in thin frames", () => {
		for (const kind of ["chromatic-dream", "stacked-shutter"] as const) {
			const { graph } = plan({ kind, width: 1, height: 8 });
			const reduced = graph.passes.filter((p) => p.width !== undefined);
			expect(reduced.length).toBeGreaterThan(0);
			for (const pass of reduced)
				expect(pass).toMatchObject({ width: 1, height: 1 });
		}
	});
	it("rejects invalid inputs and missing masks", () => {
		expect(isFootage("other")).toBe(false);
		expect(() => plan({ kind: "banana-rain", width: 0 })).toThrow(RangeError);
		expect(() => plan({ kind: "rising-beams", values: [Number.NaN] })).toThrow(
			RangeError
		);
		const kind = "pearl-frame";
		const inputs = session({ kind });
		inputs.data.textures = [];
		expect(() => footageGraph({ kind, session: inputs })).toThrow(/texture/);
	});
});

describe("Shared deep glow", () => {
	const base = {
		width: 320,
		height: 180,
		layer: 0,
		stages: [flat, flat, flat, flat, flat],
	};
	it("uses the same reduced size on every iteration and reads the odd buffer", () => {
		const graph = layerGraph(base);
		expect(
			deepGlow({
				...base,
				graph,
				iterations: 4,
				radius: 50,
				quality: 0.5,
				ratio: 0.48,
				gamma: 2.28,
				exposure: ({ time }) => time,
			})
		).toBe(14);
		expect(graph.passes[1]).toMatchObject({ width: 80, height: 45 });
		expect(graph.passes[2].uniforms.u_steps).toBeCloseTo(0.24);
		expect(graph.passes[3].uniforms.u_steps).toBeCloseTo(0.76);
		expect(graph.passes[13].inputs).toEqual({
			u_inputTex: 0,
			u_thresholdTex: 1,
			u_blurTex: 13,
		});
		expect(
			graph.timing({ seconds: 2, time: 0.75, duration: 4 }).readFloatLE(12 * 32)
		).toBe(0.75);
	});
	it("bounds iteration count and rejects invalid glow settings before emitting stages", () => {
		const graph = layerGraph(base);
		for (const options of [
			{ iterations: 0 },
			{ iterations: 9 },
			{ iterations: 2.1 },
			{ quality: 0 },
			{ ratio: -1 },
			{ gamma: 0 },
			{ radius: Infinity },
			{ stages: [] },
		]) {
			expect(() => deepGlow({ ...base, ...options, graph })).toThrow(
				RangeError
			);
		}
		expect(graph.passes).toHaveLength(0);
	});
});
