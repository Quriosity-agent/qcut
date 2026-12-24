// @vitest-environment node
import { describe, expect, it } from "vitest";
import { discControls, isDisc } from "../qcut-independent-effect/seek-disc.js";
import { SEEK_DISC_PRESETS } from "../qcut-independent-effect/seek-disc-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	camcorderLabels,
	camcorderLowPass,
	camcorderNoise,
} from "../qcut-independent-effect/seek-camcorder.js";

describe("disc camcorder", () => {
	it("distinguishes an untouched disc from explicitly set sliders", () => {
		expect(isDisc(SEEK_DISC_PRESETS[0].kind)).toBe(true);
		expect(discControls({ values: [] })).toEqual({
			wear: 0.5,
			sticker: 1,
			intensity: 1,
			filter: 1,
			lens: 3,
			edge: 1.5,
			grain: 5,
		});
		expect(discControls({ values: [0, 0, 0, 0] })).toEqual({
			wear: 0,
			sticker: 0,
			intensity: 0,
			filter: 0,
			lens: 0,
			edge: 0,
			grain: 0,
		});
	});
	it("drives both the grain and the secondary low pass from texture", () => {
		const controls = discControls({ values: [0.72, 0.34, 0.64, 0.42] });
		expect(controls.lens).toBeCloseTo(2.635776);
		expect(controls.edge).toBeCloseTo(0.441);
		expect(controls.wear).toBe(0.72);
		expect(controls.grain).toBeCloseTo(3.6);
		expect(controls.sticker).toBe(0.34);
	});
	const width = 320,
		height = 180;
	const materials = Array.from({ length: 4 }, () =>
		Buffer.from("void main(){}")
	);
	it("preserves the first blurred input for the sharpening stage", () => {
		const graph = layerGraph({ width, height });
		const plan = {
			graph,
			width,
			height,
			materials,
			sharpness: 3.6,
			step: 0.261,
			blur: 0.432,
		};
		const first = camcorderLowPass({ ...plan, layer: 0 });
		const second = camcorderLowPass({
			...plan,
			layer: first,
			verticalOnly: true,
		});
		expect([first, second]).toEqual([4, 7]);
		expect(graph.passes[first - 1].inputs).toEqual({
			inputImageTexture: 3,
			firstBlurTexture: 2,
		});
		expect(graph.passes[second - 1].inputs).toEqual({
			inputImageTexture: 6,
			firstBlurTexture: 5,
		});
	});
	it("keeps the two upper corner offsets and lower right label separate", () => {
		const graph = layerGraph({ width, height });
		camcorderLabels({
			graph,
			width,
			height,
			materials,
			layer: 0,
			opacity: 0.3,
			first: -5,
		});
		expect(graph.passes[0].uniforms).toMatchObject({
			LUoffset: [34.8, -32],
			RUoffset: [34, 31.8],
			uniAlpha: 0.3,
		});
		expect(graph.passes[1].inputs).toEqual({
			inputImageTexture: 1,
			RightDownTexture: -8,
		});
	});
	it("avoids an undefined smoothstep on the collapsed luma ramp", () => {
		const graph = layerGraph({ width, height });
		const bytes = Buffer.from(
			"void main(){float f=smoothstep(u_Range.x-u_Range.y, u_Range.x, gray);}"
		);
		camcorderNoise({
			graph,
			width,
			height,
			bytes,
			layer: 0,
			grain: 3.6,
			scale: 1,
			texture: -1,
		});
		expect(graph.passes[0].source).not.toContain("smoothstep");
		expect(graph.passes[0].uniforms).toMatchObject({
			texScale: 1,
			u_Alpha: 3.6,
		});
	});
});
