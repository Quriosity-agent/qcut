// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cardGlowGraph,
	isCardGlow,
} from "../qcut-independent-effect/layer-cards-glow.js";
import { LAYER_CARDS_GLOW_PRESETS } from "../qcut-independent-effect/layer-cards-glow-presets.js";

const camera = Buffer.from("uniform mat4 u_pMat; uniform mat4 u_mvMat;");
const flat = Buffer.from("void main(){}");
const blur = Buffer.from(
	"void main(){gl_FragData[0] = texture2D(u_InputTexture, uv0);}"
);
const motion = Buffer.from(
	"void main(){vec2 p=u_positionVec2Vector[5]+u_scaleVec2Vector[5]+u_rotationFloatVector[5];}"
);
const setup = {
	width: 320,
	height: 180,
	values: [],
	stages: [camera, flat, blur, blur, flat, flat],
};
function keys({ channels }: { channels: Record<string, number[]> }) {
	const tracks = Object.entries(channels).map(([name, values]) => {
		const row = values.join(",");
		return `['${name}']={{{0,0,1,1},{0,3},{{${row}},{${row}}},{6417},{2}}}`;
	});
	return Buffer.from("local ae_keyframes={" + tracks.join(",") + "}");
}
const spring = {
	...setup,
	kind: "spring-halo",
	animation: keys({
		channels: {
			"LumiLayer_14-trs#position#vector": [675, 480, 0],
			"LumiLayer_14-trs#scale#vector": [75, 75, 100],
			"LumiBCCGlowOBS_32-effect0#glowIntensity#number": [3],
			"LumiDirectionBlur_32-effect1#angle#number": [95],
			"LumiDirectionBlur_32-effect1#intensity#number": [2.9],
		},
	}),
} as const;
const anime = {
	...setup,
	kind: "anime-halo",
	stages: [motion, flat, blur, blur, flat, flat],
	animation: keys({
		channels: {
			"LumiMotionBlur2D_35-effect0#position#vector": [0.75, 0.25],
			"LumiMotionBlur2D_35-effect0#scale_x#number": [2],
			"LumiMotionBlur2D_35-effect0#rotate#number": [12],
			"LumiMotionBlur2D_35-effect0#ae_pre_position#vector": [0, 1],
			"LumiMotionBlur2D_35-effect0#ae_pre_scale_x#number": [1],
			"LumiMotionBlur2D_35-effect0#ae_pre_rotate#number": [-8],
			"LumiBCCGlowOBS_35-effect1#glowThreshold#number": [0.125],
		},
	}),
} as const;
function parameters({
	graph,
	slot,
	count = 4,
}: {
	graph: ReturnType<typeof cardGlowGraph>["graph"];
	slot: number;
	count?: number;
}) {
	const stamp = graph.timing({ time: 1, seconds: 1, duration: 3 });
	return Array.from({ length: count }, (_, i) =>
		stamp.readFloatLE(slot * 32 + i * 4)
	);
}
describe("Animated card glow graphs", () => {
	it("requires the shutter, projection and animation contracts", () => {
		expect(isCardGlow("shake-lens")).toBe(false);
		for (const p of LAYER_CARDS_GLOW_PRESETS) {
			expect(isCardGlow(p.kind)).toBe(true);
			expect(p.stages).toHaveLength(5);
			expect(p.animation.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
		expect(() => cardGlowGraph({ ...anime, stages: setup.stages })).toThrow(
			/shutter/
		);
		expect(() => cardGlowGraph({ ...spring, stages: anime.stages })).toThrow(
			/projection/
		);
		expect(() => cardGlowGraph({ ...spring, animation: null })).toThrow(
			/track/
		);
	});
	it("keeps the mask and both mirrored passes at a shared aspect-correct size", () => {
		for (const [width, height, w, h] of [
			[320, 180, 240, 135],
			[480, 640, 240, 320],
			[96, 128, 96, 128],
			[1024, 1, 240, 1],
		]) {
			const { graph } = cardGlowGraph({ ...spring, width, height });
			for (const pass of graph.passes.slice(1, 4))
				expect(pass).toMatchObject({ width: w, height: h });
			for (const pass of graph.passes.slice(2, 4))
				expect(pass.source).toContain("abs(mod(uv0,2.)");
			expect(graph.passes[4].inputs).toEqual({
				u_InputTexture: 1,
				u_BlurTexture: 4,
			});
		}
	});
	it("distinguishes an unset travel slider from zero and the maximum", () => {
		const { graph } = cardGlowGraph(spring);
		const original = parameters({ graph, slot: 0 });
		expect(original[0]).toBeCloseTo(4 / 9);
		expect(original.slice(1)).toEqual([0.5, 0.75, 0.75]);
		const zero = cardGlowGraph({ ...spring, values: [0, 0, 0, 0] });
		expect(parameters({ graph: zero.graph, slot: 0 })).toEqual([0, 0, 1, 1]);
		expect(parameters({ graph: zero.graph, slot: 4 })[1]).toBe(0);
		const full = cardGlowGraph({ ...spring, values: [1, 1, 1, 1] });
		expect(parameters({ graph: full.graph, slot: 0 }).slice(1)).toEqual([
			0.75, 0.5, 0.5,
		]);
		expect(parameters({ graph: full.graph, slot: 4 })[1]).toBe(6);
		expect(parameters({ graph: full.graph, slot: 5, count: 2 })).toEqual([
			5, -5,
		]);
		expect(full.timing.duration).toBeCloseTo(3.002993, 7);
	});
	it("centers current and previous shutter positions without shifting scale", () => {
		const { graph } = cardGlowGraph(anime);
		expect(parameters({ graph, slot: 0, count: 8 })).toEqual([
			0.25, -0.25, 2, 12, -0.5, 0.5, 1, -8,
		]);
		expect(parameters({ graph, slot: 1 })[0]).toBe(0.125);
		expect(graph.passes[0].uniforms).toMatchObject({
			u_minSamples: 12,
			u_maxSamples: 24,
		});
		expect(graph.passes[5].inputs).toEqual({
			u_sourceTexture: 5,
			u_baseTexure: 0,
		});
	});
	it("resolves the odd deep-glow target after three visible iterations", () => {
		const animation = keys({
			channels: {
				"LumiDeepGlow_27-effect0#exposure#number": [0.5],
				"LumiLayer_27-trs#scale#vector": [125, 150, 100],
			},
		});
		const { graph } = cardGlowGraph({
			...setup,
			animation,
			kind: "flash-halo",
			stages: [flat, flat, flat, flat, flat, camera],
		});
		expect(graph.passes).toHaveLength(16);
		for (const [slot, count] of [
			[2, 3],
			[6, 3],
			[10, 6],
		]) {
			expect(graph.passes[slot]).toMatchObject({
				width: 112,
				height: 62,
				uniforms: { u_steps: count, u_angle: 0 },
			});
			expect(graph.passes[slot + 1].uniforms.u_angle).toBe(90);
			expect(parameters({ graph, slot: slot + 2 })[0]).toBe(0.5);
		}
		expect(graph.passes[13].inputs).toEqual({
			u_inputTex: 0,
			u_thresholdTex: 1,
			u_blurTex: 13,
		});
		expect(parameters({ graph, slot: 14 })).toEqual([0, 0, 1.25, 1.5]);
	});
});
