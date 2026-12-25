// @vitest-environment node
import { describe, expect, it } from "vitest";
import { prismImpactPlan } from "../qcut-independent-effect/layer-prism-impact.js";
import { LAYER_PRISM_IMPACT_PRESETS } from "../qcut-independent-effect/layer-prism-impact-presets.js";
function fixture({
	width = 320,
	height = 180,
	values = [],
}: {
	width?: number;
	height?: number;
	values?: number[];
} = {}) {
	const channels = {
		"LumiMotionBlur2D_124-effect1#position#vector": "0.625,0.25",
		"LumiMotionBlur2D_124-effect1#ae_pre_position#vector": "0.75,0.625",
		"LumiMotionBlur2D_124-effect1#scale_x#number": "2",
		"LumiMotionBlur2D_124-effect1#ae_pre_scale_x#number": "1.5",
		"LumiMotionBlur2D_124-effect1#vIntensity#number": "0.75",
		"LumiAnimSeqLoadAndCrop_172-effect0#seqTime#number": "1.25",
		"LumiAnimSeqLoadAndCrop_172-effect0#opacity#number": "0.7",
		"LumiLayer_204-trs#xPosition#number": "540",
		"LumiLayer_204-trs#yPosition#number": "960",
		"LumiGlow_37-effect0#threshold#number": "0.25",
		"LumiOpticsCompensation_35-effect0#fov#number": "120",
		"LumiOpticsCompensation_35-effect0#center#vector": "0.1,0.7",
		"LumiBlit_40-effect0#GlobalTransform#number": "50",
		"LumiBlit_40-effect0#ScaleStart#number": "150",
		"LumiBlit_40-effect0#CenterStart#vector": "540,300",
		"LumiRadialBlur_41-effect0#amount#number": "50",
	};
	const rows = Object.entries(channels).map(
		([key, v]) =>
			"['" + key + "']={{{0,0,1,1},{0,3},{{" + v + "},{" + v + "}}}},"
	);
	const bytes = Buffer.from(
		"varying vec2 uv0; void main(){gl_FragData[0]=vec4(uv0,0.,1.);}"
	);
	return {
		width,
		height,
		values,
		data: {
			fragment: bytes,
			stages: Array<typeof bytes>(13).fill(bytes),
			textures: [],
			kernel: undefined,
			kernelVertex: undefined,
			animation: Buffer.from("local ae_keyframes={" + rows.join("\n") + "}"),
		},
	};
}
function sample({
	graph,
	time = 1,
}: {
	graph: ReturnType<typeof prismImpactPlan>["graph"];
	time?: number;
}) {
	const packet = graph.timing({ time, seconds: time, duration: 120 });
	return ({
		index,
		axis = 0,
		enabled = false,
	}: {
		index: number;
		axis?: number;
		enabled?: boolean;
	}) => {
		const pass = graph.passes[index];
		const slot = enabled ? pass.enabledSlot : pass.clockSlot;
		if (slot === undefined) throw new Error("Missing pass slot");
		return packet.readFloatLE(32 * slot + axis * 4);
	};
}
describe("prism impact", () => {
	it("pins motion, displacement map and adjustment shaders", () => {
		const [preset] = LAYER_PRISM_IMPACT_PRESETS;
		expect(preset.stages).toHaveLength(13);
		expect(preset.textures[0]).toMatchObject({
			name: "heightMap",
			width: 252,
			height: 122,
		});
		const input = fixture();
		input.data.stages.pop();
		expect(() => prismImpactPlan(input)).toThrow(/Incomplete/);
	});
	it("retains the previous shutter pose through the opening ramp", () => {
		const { graph } = prismImpactPlan(fixture());
		const first = sample({ graph, time: 0 });
		expect(first({ index: 0 })).toBe(0.125);
		expect(first({ index: 0, axis: 1 })).toBe(-0.25);
		expect(first({ index: 0, axis: 2 })).toBeCloseTo(1.0001, 6);
		expect(first({ index: 0, axis: 6 })).toBe(1.5);
		expect(first({ index: 10 })).toBeCloseTo(0.0002, 7);
		expect(sample({ graph })({ index: 0, axis: 2 })).toBe(2);
	});
	it("moves the mask only in wide frames and uses a premultiplied height channel", () => {
		const { graph, premultiply } = prismImpactPlan(fixture());
		expect(premultiply).toBe("heightMap");
		const landscape = sample({ graph });
		const depth = landscape({ index: 1, axis: 6 });
		expect(depth).toBeCloseTo(4.937968, 5);
		expect(landscape({ index: 1, axis: 0 })).toBeCloseTo(5.836488, 5);
		expect(landscape({ index: 1, axis: 1 })).toBeCloseTo(-10.019966, 5);
		expect(landscape({ index: 1, axis: 4 }) / depth).toBeCloseTo(
			(-35 * (320 / 180)) / 540,
			6
		);
		const portrait = prismImpactPlan(fixture({ width: 180, height: 320 }));
		expect(sample(portrait)({ index: 1, axis: 4 })).toBe(0);
		expect(graph.passes[2]).toMatchObject({ width: 80, height: 45 });
		expect(graph.passes[8]).toMatchObject({ width: 52, height: 29 });
		expect(graph.passes[10].sourceAlpha).toBe(true);
		expect(landscape({ index: 7 })).toBeCloseTo(0.55, 6);
	});
	it("gates the white flash and stops glow before lens blur", () => {
		const { graph, timing } = prismImpactPlan(fixture());
		expect(timing.duration).toBeGreaterThan(3600);
		for (const [time, flash, glow, lens] of [
			[0.499999, 0, 1, 1],
			[0.5, 1, 1, 1],
			[0.566666, 0, 1, 1],
			[1.7, 0, 0, 1],
			[1.866666, 0, 0, 0],
			[120, 0, 0, 0],
		]) {
			const clock = sample({ graph, time });
			expect(clock({ index: 6 })).toBe(flash);
			expect(clock({ index: 7, enabled: true })).toBe(glow);
			expect(clock({ index: 13, enabled: true })).toBe(lens);
		}
	});
	it("clamps large distortion, splits scale by axis and keeps the shared center key", () => {
		const { graph, timing } = prismImpactPlan(
			fixture({ values: [1, 0.3, 0.8, 0.6, 0, 1] })
		);
		expect(timing.initialSpeed).toBeCloseTo(2.4);
		const clock = sample({ graph });
		expect(clock({ index: 7 })).toBe(0);
		expect(clock({ index: 13 })).toBeCloseTo(117648.805, 1);
		expect(clock({ index: 16 })).toBeCloseTo(1.25, 5);
		expect(clock({ index: 16, axis: 1 })).toBe(1);
		expect(clock({ index: 16, axis: 2 })).toBe(0.5);
		expect(clock({ index: 16, axis: 3 })).toBe(1 - 540 / 1920);
		expect(clock({ index: 18 })).toBeCloseTo(0.125, 4);
		const stopped = prismImpactPlan(fixture({ values: [0, 0, 0] }));
		expect(stopped.timing.initialSpeed).toBe(0);
		expect(sample(stopped)({ index: 18 })).toBe(0);
	});
	it("keeps particle opacity separate from the shutter alpha on restored packages", () => {
		const empty = prismImpactPlan(fixture());
		expect(empty.clips).toEqual([]);
		expect(empty.video).toBeUndefined();
		const restored = prismImpactPlan({ ...fixture(), particles: true });
		expect(restored.clips).toHaveLength(1);
		expect(restored.clips[0]).toMatchObject({
			width: 360,
			height: 640,
			frames: 90,
			fps: 30,
		});
		expect(restored.video?.({ seconds: 1, time: 1, duration: 3 })).toEqual([
			36,
		]);
		expect(restored.graph.passes[4].inputs.u_seqTexture).toBe(-2);
		expect(restored.graph.passes[5].uniforms.u_blendMode).toBe(12);
		expect(restored.graph.passes[6].inputs).toMatchObject({
			inputImageTexture1: 6,
			inputImageTexture2: 1,
		});
		expect(sample(restored)({ index: 4 })).toBeCloseTo(0.7, 6);
	});
});
