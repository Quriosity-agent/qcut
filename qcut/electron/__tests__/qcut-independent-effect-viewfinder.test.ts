import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { PANEL_PROFILES } from "../qcut-independent-effect/face-panel-presets.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";
import {
	decodeViewfinder,
	viewfinderFrame,
	viewfinderIndices,
	viewfinderMaterial,
} from "../qcut-independent-effect/face-viewfinder.js";

describe("viewfinder panel", () => {
	it("selects all five authored frames with their distinct mirror extents", () => {
		const ratios = [
			[9, 16, -5, 0.86],
			[3, 4, -6, 0.87],
			[1, 1, -7, 0.8],
			[4, 3, -8, 0.87],
			[16, 9, -9, 0.86],
		];
		for (const [w, h, frame, imgSize] of ratios)
			expect(
				viewfinderFrame({ width: w * 100, height: h * 100 })
			).toMatchObject({ frame, imgSize });
		expect(viewfinderFrame({ width: 1080, height: 1920 })).toMatchObject({
			mirrorX: 0.75,
			mirrorY: 0.644,
		});
	});
	it("holds the shutter while the face reticle loops independently", () => {
		expect(viewfinderIndices({ seconds: 0, speed: 0.33 })).toEqual([11, 0]);
		expect(viewfinderIndices({ seconds: 0.5, speed: 0.33 })).toEqual([3, 15]);
		expect(viewfinderIndices({ seconds: 1.9, speed: 0 })).toEqual([11, 0]);
		expect(viewfinderIndices({ seconds: 0, speed: 1 })).toEqual([3, 0]);
	});
	it("keeps the film texture on face loss and tracks the cheek on reacquisition", () => {
		const profile = PANEL_PROFILES.find((p) => p.layout === "viewfinder");
		if (!profile) throw new Error("Missing viewfinder.");
		const graph = layerGraph({ width: 480, height: 640 });
		const settings = {
			width: 480,
			height: 640,
			graph,
			controls: effectControls({ profile }).map((p) => p.defaultValue),
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
		};
		expect(() => viewfinderMaterial({ ...settings, shaders: [] })).toThrow(
			/Incomplete/
		);
		const update = viewfinderMaterial(settings);
		const composition = graph.passes.at(-1);
		expect(composition?.inputs).toMatchObject({
			sucaiTexture: -6,
			myfilter: -4,
			_MainTex: -11,
		});
		expect(graph.passes[5].inputs.inputImageTexture2).toBe(-3);
		expect(graph.passes[6].inputs.inputImageTexture2).toBe(-2);
		const clock = ({ component }: { component: number }) =>
			graph
				.timing({ time: 0, seconds: 0, duration: 4 })
				.readFloatLE((composition?.clockSlot ?? 0) * 32 + component * 4);
		const points = Array.from({ length: 106 }, () => ({ x: 240, y: 320 }));
		points[82] = { x: 120, y: 160 };
		points[83] = { x: 360, y: 480 };
		update({ seconds: 0, sample: { points, yaw: -0.25 } });
		expect(clock({ component: 1 })).toBeCloseTo(0.375);
		expect(clock({ component: 2 })).toBeCloseTo(0.625);
		expect(clock({ component: 3 })).toBeCloseTo(0.1);
		update({ seconds: 0.25, sample: null });
		expect(clock({ component: 3 })).toBe(0);
		update({ seconds: 0.5, sample: { points, yaw: 0.5 } });
		expect(clock({ component: 1 })).toBeCloseTo(0.75);
		expect(clock({ component: 2 })).toBeCloseTo(0.25);
		expect(clock({ component: 3 })).toBeCloseTo(0.1);
		expect(() =>
			update({ seconds: 1, sample: { points: points.slice(0, 6) } })
		).toThrow(RangeError);
	});
	it("rejects a truncated texture before invoking the image decoder", async () => {
		await expect(
			decodeViewfinder({
				png: Buffer.alloc(7),
				width: 480,
				height: 640,
				signal: new AbortController().signal,
			})
		).rejects.toThrow(/texture size/);
	});
});
