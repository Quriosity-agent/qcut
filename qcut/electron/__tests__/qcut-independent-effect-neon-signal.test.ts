import { describe, it, expect } from "vitest";
import {
	neonSignal,
	neonTimeline,
} from "../qcut-independent-effect/face-neon-signal.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { NEON_SIGNAL } from "../qcut-independent-effect/face-neon-signal-preset.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function motion() {
	const lines = [
		"ADBE_Glitch_Signal_1_CN",
		"ADBE_Glitch_Signal_2_HN",
		"ADBE_Glitch_Signal_2_OP",
		"ADBE_Opacity_Add_Mat",
	].map((name) => '["' + name + '"]={{{0.2,0.2,0.8,0.8},{0,90},{{0},{100}}}}');
	return Buffer.from("data.ae_attribute={" + lines.join(",") + "}");
}

describe("neon signal", () => {
	it("keeps the foreground sequence independent of the stretched signal and rewinds without accumulating state", () => {
		const sample = neonTimeline({ animation: motion() });
		const frame = { seconds: 1.5, time: 1.5, duration: 6 };
		expect(sample.first(frame)).toBeCloseTo(0.15, 3);
		expect(sample.second(frame)).toBeCloseTo(0.15, 3);
		expect(sample.opacity(frame)).toBeCloseTo(0.25, 3);
		expect(sample.additive(frame)).toBeCloseTo(0.5, 3);
		expect(sample.indices(frame)).toEqual([10, 45]);
		expect(sample.indices({ seconds: 2.95 })).toEqual([31, 88]);
		expect(sample.indices({ seconds: 3 })).toEqual([0, 0]);
		expect(sample.indices({ seconds: 0.25 })).toEqual([0, 7]);
		expect(sample.opacity({ ...frame, duration: 2, seconds: 1.4 })).toBeCloseTo(
			0.5,
			3
		);
	});
	it("binds two sequences and a camera mask, shrinking the two noise branches and packed glow independently", () => {
		const width = 1080,
			height = 1920;
		const graph = layerGraph({ width, height });
		const controls = effectControls({ profile: NEON_SIGNAL }).map(
			({ defaultValue }) => defaultValue
		);
		const shaders = NEON_SIGNAL.shaders.map(() => Buffer.from("void main(){}"));
		const surface = {
			width,
			height,
			graph,
			controls,
			shaders,
			animation: motion(),
			coverage: -3,
		};
		neonSignal(surface);
		expect(
			graph.passes
				.filter((p) => p.inputs._MainTex !== undefined)
				.map((p) => p.inputs._MainTex)
		).toEqual([-8, -9]);
		expect(
			graph.passes
				.filter((p) => p.uniforms.moireSize !== undefined)
				.map(({ width, height }) => [width, height])
		).toEqual([
			[540, 960],
			[540, 960],
		]);
		const glow = graph.passes.filter((p) => p.uniforms.ColorRadius);
		expect(glow).toHaveLength(4);
		expect(glow[0]).toMatchObject({ width: 360, height: 640 });
		expect(
			graph.passes.find((p) => p.inputs.inputImageTexture2 !== undefined)
				?.inputs.u_FaceMaskTex
		).toBe(-3);
		expect(() => neonSignal({ ...surface, shaders: shaders.slice(1) })).toThrow(
			/Incomplete/
		);
	});
});
