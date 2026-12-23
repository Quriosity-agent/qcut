// @vitest-environment node
import { describe, it, expect } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	layerLayout,
	nearestAspect,
} from "../qcut-independent-effect/layer-layout.js";
import { temperatureMatrix } from "../qcut-independent-effect/plate-temperature.js";
import { readAnimationLiteral } from "../qcut-independent-effect/animation-literal.js";

function layout({ width = 1920, height = 1080 } = {}) {
	const graph = layerGraph({ width, height });
	const animation = Buffer.from(`local ae_attribute={
 ['LumiAnimSeqLoadAndCrop_1-effect0']={
 specify_9_16=true,specify_16_9=true,specify_4_3=false,
 scale_16_9=1.5,position_16_9=Amaz.Vector2f(.3,.5),pivot_16_9=Amaz.Vector2f(.2,.1),
 rotation_16_9=90,cropType_16_9=1,edgeType_16_9=0,opacity_16_9=.75,
 scale_9_16=1,position_9_16=Amaz.Vector2f(.6,.7),pivot_9_16=Amaz.Vector2f(.5,.5),
 rotation_9_16=0,cropType_9_16=2,edgeType_9_16=3,opacity_9_16=1,
 globalOpacity=.5,globalScale=2
 }
 }`);
	return { graph, ...layerLayout({ animation, width, height, graph }) };
}
describe("verified composition layouts", () => {
	it("selects only enabled layouts and keeps angles in degrees", () => {
		expect(layout().placement({ id: 1 })).toEqual({
			name: "16_9",
			fit: "fill",
			edge: "tile",
			pose: {
				scale: 3,
				opacity: 0.375,
				pivotX: 0.2,
				pivotY: 0.1,
				x: 0.3,
				y: 0.5,
				angle: 90,
			},
		});
		const portrait = layout({ width: 1080, height: 1920 });
		expect(portrait.placement({ id: 1 })).toMatchObject({
			name: "9_16",
			fit: "fit",
			edge: "empty",
		});
		expect(portrait.place({ id: 1, layer: -1 })).toBe(1);
		expect(portrait.graph.passes).toHaveLength(1);
		expect(() => portrait.placement({ id: 2 })).toThrow();
	});
	it("resolves square and ultrawide inputs without guessing an unknown aspect", () => {
		const choices = ["5.8", "1_1", "2_1", "2.35_1"];
		expect(nearestAspect({ choices, aspect: 0.51 })).toBe("5.8");
		expect(nearestAspect({ choices, aspect: 1.11 })).toBe("1_1");
		expect(nearestAspect({ choices, aspect: 2.22 })).toBe("2.35_1");
		expect(() =>
			nearestAspect({ choices: ["unknown"], aspect: 0.5 })
		).toThrow();
	});
	it.each([
		"Amaz.Vector3f(1,2)",
		"Amaz.Vector2f(1,2,3)",
		"Amaz.Vector2f(1,1/2)",
		"Amaz.Vector3f(0,0,run())",
		"Amaz.Vector5f(1,2,3,4,5)",
	])("rejects non-literal or malformed vectors %s", (v) => {
		expect(() =>
			readAnimationLiteral({ text: "local data={uv=" + v + "}", name: "data" })
		).toThrow();
	});
	it("adapts both white point axes and clamps the complete slider range", () => {
		expect(temperatureMatrix({ temperature: 0 })).toEqual([
			[1, 0, 0],
			[0, 1, 0],
			[0, 0, 1],
		]);
		expect(temperatureMatrix({ temperature: 1, tint: -1 })).toEqual(
			temperatureMatrix({ temperature: 3, tint: -2 })
		);
		for (const temperature of [-1, -0.5, 0, 0.5, 1]) {
			for (const tint of [-1, 0, 1]) {
				const matrix = temperatureMatrix({ temperature, tint });
				expect(matrix.flat().every(Number.isFinite)).toBe(true);
			}
		}
		expect(temperatureMatrix({ temperature: 0, tint: 1 })).not.toEqual(
			temperatureMatrix({ temperature: 0, tint: -1 })
		);
		expect(() => temperatureMatrix({ temperature: NaN })).toThrow();
	});
});
