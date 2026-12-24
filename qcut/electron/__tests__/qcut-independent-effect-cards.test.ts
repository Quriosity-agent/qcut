// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cardAxis,
	cardsGraph,
	isCards,
} from "../qcut-independent-effect/layer-cards.js";
import {
	mirrorRotation,
	mirrorTarget,
} from "../qcut-independent-effect/layer-cards-mirror.js";
import { LAYER_CARDS_PRESETS } from "../qcut-independent-effect/layer-cards-presets.js";

const flat = Buffer.from("varying vec2 uv0;");
const camera = Buffer.from(
	Array.from(
		{ length: 6 },
		(_, index) => `uniform mat4 u_mvMat${index}; uniform mat4 u_pMat${index};`
	).join("\n")
);
const base = {
	width: 853,
	height: 481,
	values: [],
	stages: [camera, flat, flat],
};
function animation({ channels }: { channels: Record<string, number[]> }) {
	const keys = Object.entries(channels).map(([name, values]) => {
		const row = values.join(",");
		return `['${name}']={{{0,0,1,1},{0,3},{{${row}},{${row}}},{6417},{2}}}`;
	});
	return Buffer.from("local ae_keyframes = {" + keys.join(",") + "}");
}
function poses({ ids }: { ids: number[] }) {
	const channels: Record<string, number[]> = {};
	for (const id of ids) {
		const axis =
			id === 35
				? "direction_y"
				: id === 931 || id === 936
					? "direction_x"
					: "rotation_x";
		for (const prefix of ["", "ae_pre_"]) {
			const head = `LumiMotionBlur3D_${id}-effect0#${prefix}`;
			channels[head + "position#vector"] = [prefix ? 0.25 : 0.75, 0.5, -0.125];
			channels[head + axis + "#number"] = [prefix ? 7 : 24];
		}
	}
	return animation({ channels });
}
function timing({
	graph,
	slot = 0,
}: {
	graph: ReturnType<typeof cardsGraph>["graph"];
	slot?: number;
}) {
	const bytes = graph.timing({ time: 1, seconds: 1, duration: 3 });
	return Array.from({ length: 8 }, (_, i) =>
		bytes.readFloatLE(slot * 32 + i * 4)
	);
}
describe("Independent animated cards", () => {
	it("binds every card to distinct material pins", () => {
		expect(isCards("triptych")).toBe(false);
		expect(new Set(LAYER_CARDS_PRESETS.map((p) => p.effectId)).size).toBe(5);
		for (const p of LAYER_CARDS_PRESETS) {
			expect(isCards(p.kind)).toBe(true);
			for (const pin of [p.fragment, ...p.stages])
				expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
			if (p.kind !== "mirror-plane")
				expect(p.animation.file).toMatch(/LumiExportData\.lua$/);
		}
	});
	it("snaps rotation only within the inclusive native intervals", () => {
		for (const [low, high, angle] of [
			[0.12, 0.13, 315],
			[0.24, 0.25, 270],
			[0.37, 0.38, 225],
			[0.49, 0.5, 180],
			[0.62, 0.63, 135],
			[0.74, 0.75, 90],
			[0.87, 0.88, 45],
		]) {
			for (const rotate of [low, high])
				expect(mirrorRotation({ rotate })).toBe(angle);
			for (const rotate of [low - 1e-4, high + 1e-4])
				expect(mirrorRotation({ rotate })).toBeCloseTo((1 - rotate) * 360, 8);
		}
	});
	it("matches fractional target truncation and signed aspect compensation", () => {
		for (const [width, height, w, h] of [
			[128, 72, 294, 165],
			[320, 180, 736, 414],
			[480, 640, 1104, 1472],
			[1920, 1080, 4416, 2484],
		]) {
			expect(mirrorTarget({ width, height, range: 0.5 })).toEqual({
				width: w,
				height: h,
				lineOffset: 0,
			});
		}
		expect(
			mirrorTarget({ width: 4, height: 3, range: 1 }).lineOffset
		).toBeCloseTo(0.5 * 1.415 * 1.25);
		expect(
			mirrorTarget({ width: 3, height: 4, range: 0 }).lineOffset
		).toBeCloseTo(-0.5 * 1.415 * 0.875);
	});
	it("keeps the mirror on a two-pass path below the texture budget", () => {
		const { graph } = cardsGraph({
			...base,
			kind: "mirror-plane",
			stages: [flat, flat],
		});
		expect(graph.passes[0]).toMatchObject({
			width: 1961,
			height: 1106,
			uniforms: { baseRotate: 360 },
		});
		expect(graph.passes[1].uniforms.baseRotate).toBe(-360);
		expect(graph.passes[2].inputs.rendered).toBe(2);
	});
	it("samples a virtual enlarged RGBA8 target for UHD input", () => {
		const input = {
			...base,
			kind: "mirror-plane",
			width: 3840,
			height: 2160,
			values: [0.125, 0.5],
		} as const;
		expect(() => cardsGraph(input)).toThrow(/mirror extract/);
		const a = Buffer.from("void main(){gl_FragData[0] = vec4(1.);}");
		const b = Buffer.from(
			"void main(){gl_FragData[0] = texture2D(u_inputTexture, vUv);}"
		);
		const { graph } = cardsGraph({ ...input, stages: [a, b] });
		expect(graph.passes).toHaveLength(2);
		expect(graph.passes[0].width).toBeUndefined();
		expect(graph.passes[0].source).toContain("mirrorSample(vUv)");
		expect(graph.passes[0].uniforms.baseRotate).toBe(-315);
		for (const [width, height] of [
			[7200, 320],
			[320, 7200],
		]) {
			const narrow = cardsGraph({ ...input, width, height, stages: [a, b] });
			expect(narrow.graph.passes).toHaveLength(2);
			expect(narrow.graph.passes[0].source).toContain("mirrorSample(vUv)");
		}
		expect(graph.passes[0].uniforms.target).toMatchObject([
			8832,
			4968,
			1 + 1 / 8832,
			1 + 1 / 4968,
		]);
	});
	it("uses positive modulo at the geometry singularity", () => {
		for (const [degrees, expected] of [
			[0, -0.01],
			[90, 89.99],
			[-90, -90.01],
			[89.999, 89.999],
			[90.005, 89.995],
			[90.011, 90.011],
		]) {
			expect((cardAxis({ degrees }) * 180) / Math.PI).toBeCloseTo(expected, 6);
		}
	});
	it("preserves the lens center with zero shake intensity", () => {
		const channels = {
			"LumiRadialBlur_32-effect0#center#vector": [0.25, 0.75],
			"LumiGeometry_34-effect0#rotationAxis#number": [60],
			"LumiCCLens_42-effect0#radius#number": [50],
		};
		const { graph } = cardsGraph({
			...base,
			kind: "shake-lens",
			animation: animation({ channels }),
			values: [0, 0],
		});
		expect(timing({ graph }).slice(0, 3)).toEqual([0.25, 0.75, 0]);
		expect(timing({ graph, slot: 1 })[0]).toBeCloseTo(Math.PI / 3);
		expect(timing({ graph, slot: 2 })[0]).toBe(50);
	});
	it("scales displacement and zoom independently on an odd-sized frame", () => {
		const channels = {
			"LumiTurbulenceDisplacement_101-effect0#size#number": [10],
			"LumiTurbulenceDisplacement_101-effect0#quantity#number": [2],
			"LumiRadialBlur_101-effect1#amount#number": [40],
		};
		const { graph } = cardsGraph({
			...base,
			kind: "turbulent-hit",
			animation: animation({ channels }),
			values: [0.2, 0.25, 0.75],
		});
		expect(graph.passes[0]).toMatchObject({ width: 213, height: 120 });
		expect(graph.passes[1].inputs.noiseTexture).toBe(1);
		expect(timing({ graph }).slice(0, 2)).toEqual([1, 5]);
		expect(timing({ graph, slot: 2 })[2]).toBeCloseTo(0.3);
	});
	it("uses the authored previous pose and a Gaussian backdrop", () => {
		const input = {
			...base,
			kind: "opening-cards",
			animation: poses({ ids: [35] }),
		} as const;
		expect(() => cardsGraph({ ...input, stages: [flat, flat, flat] })).toThrow(
			/camera material/
		);
		expect(() => cardsGraph({ ...input, animation: null })).toThrow(/track/);
		const { graph, timing: clock } = cardsGraph(input);
		expect(clock).toEqual({ duration: 2.99999, speed: undefined });
		expect(timing({ graph })).toEqual([
			0.75, 0.5, -0.125, 24, 0.25, 0.5, -0.125, 7,
		]);
		expect(graph.passes[0].uniforms).toMatchObject({
			intensity: 0.8,
			zUnits: 1,
		});
		expect(graph.passes.at(-2)?.inputs).toEqual({
			foreground: 1,
			background: 5,
		});
	});
	it("composites six depth-adjusted layers in draw order", () => {
		const { graph } = cardsGraph({
			...base,
			kind: "cascade-cards",
			animation: poses({ ids: [373, 937, 935, 931, 936, 932] }),
		});
		const layers = graph.passes.filter((p) => p.inputs.u_inputTex === 0);
		expect(layers).toHaveLength(6);
		expect(layers[0].uniforms).toMatchObject({
			zUnits: 853 / 481,
			intensity: 0.5,
			u_samples: 24,
		});
		expect(layers[1].uniforms.bend).toEqual([
			0,
			14 / 21 - 54 / 45,
			35 / 21 - 7 / 45,
			45,
		]);
		expect(layers[2].uniforms.origin).toEqual([0, 360, 0]);
		expect(graph.passes.at(-2)?.inputs).toEqual({
			foreground: 10,
			background: 9,
		});
		expect(graph.passes.at(-1)?.inputs).toEqual({ original: 0, rendered: 11 });
	});
});
