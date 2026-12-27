// @vitest-environment node
import { panelSettings } from "../qcut-independent-effect/face-panel.js";
import { describe, expect, it } from "vitest";
import {
	blurBarMaterial,
	blurBarPlanes,
} from "../qcut-independent-effect/face-blur-bar.js";
import { FACE_CAPTURES } from "../qcut-independent-effect/face-capture-presets.js";
import {
	laughterIndex,
	laughterMaterial,
	laughterPlanes,
} from "../qcut-independent-effect/face-laughter.js";
import {
	mosaicMaterial,
	mosaicRegion,
} from "../qcut-independent-effect/face-mosaic.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	faceAlignment,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
const pose = {
	points: [
		{ x: 120, y: 160 },
		{ x: 360, y: 480 },
	],
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -16],
};
const time = { seconds: 0, duration: 3, time: 0 };
const shader = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
const blanks = Array<number>(45).fill(0);

describe("face capture profiles", () => {
	it("keeps uninitialized controls distinct from explicit slider defaults and zero", () => {
		for (const profile of FACE_CAPTURES) {
			const initial = panelSettings({ profile, values: [] });
			const stated = [
				profile.defaultValue,
				profile.secondaryDefault,
				...(profile.extraControls ?? []).map(
					({ defaultValue }) => defaultValue
				),
			];
			expect(panelSettings({ profile, values: stated })).toEqual({
				controls: stated,
				active: true,
			});
			const zero = stated.map(() => 0);
			expect(panelSettings({ profile, values: zero })).toEqual({
				controls: zero,
				active: true,
			});
			if (profile.layout === "laughter") {
				expect(laughterIndex({ seconds: 1.5 })).toBe(3);
				expect((initial.controls[2] - 0.5) * 0.7).toBeCloseTo(0.3);
			}
			if (profile.layout === "blur-bar") {
				expect(initial.controls).toEqual([1, 0.5, 0.75, 0.75, 0.9]);
				expect(
					panelSettings({ profile, values: [0, undefined, 0] }).controls
				).toEqual([0, 0.5, 0, 0.75, 0.9]);
			}
			if (profile.layout === "mosaic") {
				expect(initial.active).toBe(false);
				expect(panelSettings({ profile, values: [0.5] }).active).toBe(false);
				expect(
					panelSettings({ profile, values: [undefined, 0.2] }).active
				).toBe(false);
			}
		}
	});

	it("restricts projection and matte capture to profiles that use them", () => {
		expect(FACE_CAPTURES.map(({ layout }) => layout).sort()).toEqual([
			"blur-bar",
			"laughter",
			"mosaic",
		]);
		for (const profile of FACE_CAPTURES) {
			expect(faceAlignment({ profile })).toBe(
				profile.layout === "mosaic" ? "regions" : "projected"
			);
			expect(profile.requiresMatte).toBe(profile.layout === "laughter");
			if (profile.layout === "laughter") {
				expect(matteOptions({ profile })).toEqual({
					backend: "portrait-effect",
					short: 360,
				});
				expect(
					profile.streams.flatMap(({ strips }) =>
						strips.map(({ frames, width, height, startIndex }) => [
							frames,
							width,
							height,
							startIndex ?? 0,
						])
					)
				).toEqual([
					[1, 384, 308, 0],
					[15, 480, 385, 1],
				]);
			}
		}
	});
	it("orders projected slots by area and clears missing cameras", () => {
		const small = {
			points: [
				{ x: 40, y: 30 },
				{ x: 50, y: 50 },
			],
			camera: [...pose.camera.slice(0, 9), 1, 0, -20],
		};
		const both = blurBarPlanes({
			...canvas,
			sample: { ...small, secondary: pose },
		});
		expect(both.slice(0, 9)).toEqual(
			blurBarPlanes({ ...canvas, sample: pose }).slice(0, 9)
		);
		expect(both.slice(9)).not.toEqual(blanks.slice(9));
		expect(blurBarPlanes({ ...canvas, sample: null })).toEqual(blanks);
		expect(blurBarPlanes({ ...canvas, sample: { points: [] } })).toEqual(
			blanks
		);
		expect(() =>
			blurBarPlanes({ ...canvas, sample: { points: [], camera: [NaN] } })
		).toThrow("Invalid face camera");
	});
	it("ranks five published subjects and projects just the largest three laughter slots", () => {
		const faces = Array.from({ length: 5 }, (_, i) => ({
			points: [
				{ x: 0, y: 0 },
				{ x: 50 + i * 20, y: 50 + i * 20 },
			],
			camera: [...pose.camera.slice(0, 9), i, 0, -16],
		}));
		const group = { ...faces[0], peers: faces.slice(1) };
		const rows = blurBarPlanes({ ...canvas, sample: group });
		expect(rows.slice(0, 9)).toEqual(
			blurBarPlanes({ ...canvas, sample: faces[4] }).slice(0, 9)
		);
		expect(rows.slice(36)).not.toEqual(blanks.slice(36));
		const project = () =>
			laughterPlanes({ ...canvas, controls: [0.33, 0.5, 0.5] });
		const reduced = { ...faces[2], peers: faces.slice(3) };
		const text = project()({ sample: group, seconds: 0 });
		expect(text).toHaveLength(27);
		expect(text).toEqual(project()({ sample: reduced, seconds: 0 }));
		expect(() =>
			blurBarPlanes({ ...canvas, sample: { ...pose, peers: faces } })
		).toThrow("Too many panel");
	});
	it("keeps the global color and noise stages active with no projected bar", () => {
		const graph = layerGraph(canvas);
		const options = { graph, ...canvas, controls: [1, 0.5, 0.25, 0.75, 0.4] };
		expect(() => blurBarMaterial({ ...options, shaders: [] })).toThrow("six");
		const update = blurBarMaterial({
			...options,
			shaders: Array<Buffer>(6).fill(shader),
		});
		expect(graph.passes).toHaveLength(6);
		expect(graph.passes[5].mesh).toEqual({ vertices: 24, indices: 36 });
		expect(graph.passes[1]).toMatchObject({
			width: 432,
			height: 576,
			uniforms: { slider_value: 1 },
		});
		expect(graph.passes[2].uniforms).toMatchObject({
			horzIntensity: -1,
			vertIntensity: 1,
		});
		expect(graph.passes[3].uniforms).toMatchObject({
			inputWidth: 720,
			inputHeight: 1280,
			blurSize: 4,
		});
		update({ sample: pose, seconds: 0 });
		const withFace = graph.timing(time);
		update({ sample: null, seconds: 1 });
		const withoutFace = graph.timing(time);
		expect(withoutFace).not.toEqual(withFace);
		expect(withoutFace.subarray(32 * 6)).toEqual(Buffer.alloc(45 * 4));
	});
});

describe("laughter animation", () => {
	it("selects the single opening frame, advances and wraps the remaining strip", () => {
		const graph = layerGraph(canvas);
		const update = laughterMaterial({
			speed: 1,
			...canvas,
			graph,
			controls: [1, 0.5, 0.5],
			shaders: [shader],
		});
		expect(update({ sample: pose, seconds: 0 })).toEqual([0, 0]);
		expect(graph.timing(time).readFloatLE(0)).toBe(0);
		expect(update({ sample: pose, seconds: 0.03125 })).toEqual([0, 0]);
		expect(graph.timing(time).readFloatLE(0)).toBe(1);
		expect(update({ sample: pose, seconds: 0.32 })).toEqual([0, 14]);
		expect(update({ sample: pose, seconds: 0.34 })).toEqual([0, 0]);
		expect(graph.timing(time).readFloatLE(0)).toBe(0);
		expect(laughterIndex({ seconds: 0.2, speed: 0 })).toBe(2);
		expect(() => laughterIndex({ seconds: -1, speed: 1 })).toThrow(RangeError);
	});
	it("retains the preceding tilt per slot and resets the opening rotation on rewind", () => {
		const project = laughterPlanes({ ...canvas, controls: [0.33, 0.5, 0.5] });
		const first = project({ sample: pose, seconds: 0 });
		const next = project({ sample: pose, seconds: 0.1 });
		expect(first).not.toEqual(next);
		expect(project({ sample: null, seconds: 0.2 })).toEqual(
			blanks.slice(0, 27)
		);
		expect(project({ sample: pose, seconds: 0.3 })).toEqual(next);
		expect(project({ sample: pose, seconds: 0 })).toEqual(first);
		const shifted = laughterPlanes({ ...canvas, controls: [0.33, 1, 1] });
		expect(shifted({ sample: pose, seconds: 0 })).not.toEqual(first);
	});
});

describe("local mosaic", () => {
	it("expands the bottom-left box about a slightly lifted center", () => {
		expect(mosaicRegion({ ...canvas, sample: pose, range: 0 })).toEqual([
			0.25, 0.3, 0.5, 0.5,
		]);
		expect(mosaicRegion({ ...canvas, sample: pose, range: 1 })).toEqual([
			0,
			0.25 - 0.2,
			1,
			1,
		]);
		expect(mosaicRegion({ ...canvas, sample: null, range: 1 })).toEqual([
			0, 0, 0, 0,
		]);
		expect(() =>
			mosaicRegion({ ...canvas, sample: { points: [] }, range: 0.5 })
		).toThrow("rectangle");
	});
	it("sends two independent boxes, drops the second on loss and never enables a phantom region", () => {
		const graph = layerGraph(canvas);
		const options = { graph, ...canvas, controls: [0, 1] };
		expect(() => mosaicMaterial({ ...options, shaders: [] })).toThrow("single");
		const update = mosaicMaterial({ ...options, shaders: [shader] });
		expect(graph.passes[0].uniforms).toMatchObject({ grid_num: 20 });
		update({ sample: { ...pose, secondary: pose }, seconds: 0 });
		const packet = graph.timing(time);
		expect(packet.readFloatLE(32)).toBe(0.25);
		expect(packet.readFloatLE(48)).toBe(0.25);
		update({ sample: pose, seconds: 0.1 });
		expect(graph.timing(time).subarray(48)).toEqual(Buffer.alloc(64));
		update({ sample: null, seconds: 0.2 });
		expect(graph.timing(time).subarray(32)).toEqual(Buffer.alloc(80));
	});
});
