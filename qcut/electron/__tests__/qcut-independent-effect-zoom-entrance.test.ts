// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { openingClock } from "../qcut-independent-effect/layer-zoom-entrance.js";
import {
	zoomCamera,
	zoomView,
} from "../qcut-independent-effect/layer-zoom-camera.js";
import { ZOOM_ENTRANCE_PRESET } from "../qcut-independent-effect/layer-zoom-entrance-preset.js";

function frame({
	seconds,
	duration = 3,
}: {
	seconds: number;
	duration?: number;
}) {
	return { seconds, duration, time: seconds };
}
function pose({ name }: { name: string }) {
	const key = name.split("#")[1];
	const channels: Record<string, number> = {
		ae_pre_position_x: 540,
		position_x: 1080,
		ae_pre_position_y: 540,
		position_y: 0,
		ae_pre_scale_x: 1,
		scale_x: 2,
		vIntensity: 0.5,
	};
	return () => channels[key] ?? 0;
}
describe("zoom entrance", () => {
	it("pins the opening and closing mattes separately at their authored offsets", () => {
		expect(
			ZOOM_ENTRANCE_PRESET.streams.map((s) => [
				s.fps,
				s.rgbaAlpha,
				s.strips[0].startIndex,
				s.strips[0].frames,
			])
		).toEqual([
			[30, true, 41, 11],
			[30, true, 80, 8],
		]);
		expect(ZOOM_ENTRANCE_PRESET.stages.at(-1)?.file).toMatch(
			/LumiManager\.lua$/
		);
		expect(ZOOM_ENTRANCE_PRESET.animation.file).toMatch(/LumiExportData\.lua$/);
	});
	it("advances a frame before playback and holds the last opening matte on long clips", () => {
		const tick = openingClock({});
		expect(tick(frame({ seconds: 0 }))).toEqual({
			time: 0.033333,
			index: 0,
			release: 1,
		});
		expect(tick(frame({ seconds: 1.3333334 })).index).toBe(0);
		expect(tick(frame({ seconds: 1.3333336 })).index).toBe(1);
		expect(tick(frame({ seconds: 60, duration: 120 })).index).toBe(10);
		expect(openingClock({ speed: 1 })(frame({ seconds: 0.7 })).index).toBe(2);
	});
	it("releases in wall time after the minimum clip duration", () => {
		const tick = openingClock({ speed: 1 });
		expect(tick(frame({ seconds: 2.65, duration: 1 })).index).toBe(10);
		expect(tick(frame({ seconds: 2.650001, duration: 1 })).index).toBe(11);
		expect(tick(frame({ seconds: 2.825, duration: 1 }))).toMatchObject({
			release: 0.5,
			index: 16,
		});
		expect(tick(frame({ seconds: 3.01, duration: 1 }))).toMatchObject({
			release: 0,
			index: 18,
		});
		expect(tick(frame({ seconds: 2.825, duration: 4 }))).toMatchObject({
			release: 1,
			index: 10,
		});
	});
	it("uses the first closing tick for repeat draws and clears it on rewind", () => {
		const tick = openingClock({ speed: 0 });
		expect(tick(frame({ seconds: 2.66 })).index).toBe(0);
		expect(tick(frame({ seconds: 2.86 })).index).toBe(0);
		expect(tick(frame({ seconds: 2.75 })).index).toBe(18);
		expect(tick(frame({ seconds: 2.75 })).index).toBe(18);
		expect(tick(frame({ seconds: 2.66 })).index).toBe(0);
	});
	it("extrapolates the final shutter pose and restores the canvas as the release ends", () => {
		const view = zoomView({
			read: pose,
			width: 200,
			height: 100,
			strength: 1,
			at: openingClock({}),
		});
		const views = view(frame({ seconds: 0 }));
		expect(views.length).toBe(96);
		expect(views[0]).toBe(3.5);
		expect(views[12]).toBe(1.5);
		expect(views[13]).toBe(0.75);
		expect(views[80]).toBe(4.5);
		expect(views[92]).toBe(2.5);
		const end = view(frame({ seconds: 3 }));
		expect(end[80]).toBe(2);
		expect(end[92]).toBe(0);
		expect(end[93]).toBe(0);
	});
	it("rounds the camera rotation before applying the child canvas aspect", () => {
		const read = ({ name }: { name: string }) => {
			if (name.includes("rotation_z")) return () => -0.0055933339;
			if (name.includes("scale_x")) return () => 1.0000064373;
			return pose({ name });
		};
		const view = zoomView({
			read,
			width: 1920,
			height: 1080,
			strength: 1,
			at: openingClock({}),
		});
		const data = view(frame({ seconds: 0 }));
		expect(data[4]).toBe(Math.fround(-0.00009762271656654775));
		expect(data[1]).toBe(Math.fround(-data[4] * Math.fround(1920 / 1080)));
	});
	it("rejects a camera missing the complete set of projection matrices", () => {
		const size = { width: 160, height: 160 };
		const graph = layerGraph(size);
		expect(() =>
			zoomCamera({
				...size,
				layer: 0,
				graph,
				bytes: Buffer.from("uniform mat4 mvMat0;"),
				read: pose,
				strength: 1,
				at: openingClock({}),
			})
		).toThrow(/zoom projection/);
		expect(graph.passes).toHaveLength(0);
	});
});
