import { bodyFacePlane } from "../qcut-independent-effect/body-face-plane.js";
import type { FacePropSample } from "../qcut-independent-effect/face-prop-transform.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { describe, expect, it } from "vitest";
import {
	mountMotion,
	starFinished,
	type Mount,
} from "../qcut-independent-effect/body-mount-motion.js";
import { BODY_MOUNTS } from "../qcut-independent-effect/body-mount-presets.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";

function motion({
	layout,
	values = [],
}: {
	layout: Mount["layout"];
	values?: number[];
}) {
	const profile = BODY_MOUNTS.find((p) => p.layout === layout);
	if (!profile) throw new Error("Unknown mount.");
	return mountMotion({
		profile,
		frameRate: 16,
		width: 480,
		height: 640,
		values,
	});
}
function pose({
	x,
	y,
	score = 1,
}: {
	x: number;
	y: number;
	score?: number;
}): BodyPose {
	const points = Array.from({ length: 18 }, () => ({
		x,
		y,
		score,
		valid: true,
	}));
	points[1].y = y - 0.1;
	points[8].y = y + 0.1;
	points[11].y = y + 0.1;
	return { points, rect: { x: 0, y: 0, width: 1, height: 1 } };
}
describe("body-mounted sequences", () => {
	it("stops only after both non-looping strips finish, including at the slowest speed", () => {
		const profile = BODY_MOUNTS.find((p) => p.layout === "star");
		if (!profile) throw new Error("Missing single-shot mount");
		const over = starFinished({ profile, values: [0] });
		expect(over({ seconds: 2.749999 })).toBe(false);
		expect(over({ seconds: 2.75 })).toBe(true);
		expect(starFinished({ profile, values: [1] })({ seconds: 0.6875 })).toBe(
			true
		);
	});
	it("keeps the authored offset without a subject and plays the rear layer at its authored rate", () => {
		const m = motion({ layout: "cyber", values: [1 / 3, 0.75, 0.5, 0.62] });
		m.update({ seconds: 0, pose: null });
		expect(m.visible({ index: 0 })).toBe(false);
		m.update({ seconds: 0.25, pose: null });
		expect(m.transform({ index: 0 })[0]).toBeCloseTo(0.48125);
		expect(m.indices()).toEqual([5, 4]);
		expect(m.transform({ index: 1 }).slice(3)).toEqual([0.459, 0.62]);
		m.update({ seconds: 2.1875, pose: null });
		expect(m.visible({ index: 1 })).toBe(true);
		expect(m.indices()).toEqual([36, 29]);
		expect(m.visible({ index: 0 })).toBe(true);
		m.update({ seconds: 2.25, pose: null });
		expect(m.visible({ index: 0 })).toBe(false);
		m.update({ seconds: 3.5, pose: pose({ x: 0.8, y: 0.5 }) });
		expect(m.transform({ index: 0 })[0]).toBeCloseTo(0.8);
		expect(m.transform({ index: 1 })[1]).toBeCloseTo(0.625);
	});
	it("latches tracking mode until the next burst and freezes on confidence loss", () => {
		const m = motion({ layout: "cyber", values: [1 / 3] });
		const weak = pose({ x: 0.7, y: 0.8, score: 0.8 });
		const tracked = pose({ x: 0.8, y: 0.3 });
		m.update({ seconds: 0.1, pose: weak });
		m.update({ seconds: 0.2, pose: tracked });
		expect(m.transform({ index: 0 }).slice(0, 2)).toEqual([0.5, 0.5]);
		m.update({ seconds: 3, pose: null });
		m.update({ seconds: 3.5, pose: tracked });
		const first = m.transform({ index: 0 });
		m.update({ seconds: 3.6, pose: weak });
		expect(m.transform({ index: 0 })).toEqual(first);
		expect(first[1]).toBeCloseTo(0.3);
	});
	it("advances all five rings about one vertical origin and stops at the lead clip end", () => {
		const m = motion({ layout: "stack", values: [1 / 3] });
		m.update({ seconds: 0.125, pose: pose({ x: 0.3, y: 0.6 }) });
		m.update({ seconds: 0.6875, pose: pose({ x: 0.6, y: 0.4 }) });
		const front = m.transform({ index: 0 });
		const back = m.transform({ index: 4 });
		expect(front[1]).toBeCloseTo(0.6);
		expect(front[0]).toBeCloseTo(0.6);
		expect(back[1]).toBeCloseTo(0.48);
		const zoom = 1 + (2.1 * 0.152 ** 3.65) / -0.142 / 0.352;
		expect(front[3]).toBeCloseTo(0.617 * 0.9 * zoom, 6);
		expect(m.indices()).toEqual([12, 12, 16, 15, 12]);
		m.update({ seconds: 1.4375, pose: null });
		expect(m.transform({ index: 2 })[2]).toBe(0);
	});
	it("keeps the star at its initial height and never wraps a one-shot", () => {
		const m = motion({ layout: "star" });
		m.update({ seconds: 0.1, pose: pose({ x: 0.3, y: 0.7 }) });
		m.update({ seconds: 0.25, pose: pose({ x: 0.4, y: 0.3 }) });
		expect(m.transform({ index: 0 })[0]).toBeCloseTo(0.4);
		expect(m.transform({ index: 0 })[1]).toBeCloseTo(0.7);
		m.update({ seconds: 1, pose: null });
		expect(m.visible({ index: 0 })).toBe(false);
		expect(m.visible({ index: 1 })).toBe(true);
		m.update({ seconds: 2.75, pose: null });
		expect(m.visible({ index: 1 })).toBe(false);
	});
	it("anchors the halo closer to the hips without scaling the face plane", () => {
		const m = motion({ layout: "halo", values: [0.5, 0.25, 0.37] });
		m.update({ seconds: 0.25, pose: pose({ x: 0.6, y: 0.5 }) });
		const ring = m.transform({ index: 1 });
		expect(ring[1]).toBeCloseTo(0.56);
		expect(ring[3]).toBe(0.5);
		expect(m.indices()).toEqual([4, 4]);
	});
	it.each([
		[34, false],
		[35, true],
		[44, true],
		[45, false],
		[67, false],
		[68, true],
		[78, true],
		[79, false],
	] as const)("applies the hat occluder at sequence frame %i", (i, active) => {
		const m = motion({ layout: "hat", values: [1 / 3] });
		m.update({ seconds: (i + 0.001) / 30, pose: null });
		expect(m.indices()).toEqual([i]);
		expect(m.occluded()).toBe(false);
		m.update({ seconds: (i + 1.001) / 30, pose: null });
		expect(m.occluded()).toBe(active);
	});

	it("uses both authored shifts for the five-layer orbit and resets when a burst ends", () => {
		const m = motion({ layout: "stack", values: [1 / 3, 0.8] });
		m.update({ seconds: 0.1, pose: null });
		expect(m.transform({ index: 4 })[1]).toBeCloseTo(0.8);
		m.update({ seconds: 1.6, pose: null });
		m.update({ seconds: 2.5, pose: pose({ x: 0.6, y: 0.4 }) });
		expect(m.transform({ index: 0 })[1]).toBeCloseTo(0.7);
		m.update({ seconds: 4.1, pose: null });
		m.update({ seconds: 5.2, pose: null });
		expect(m.transform({ index: 0 })[1]).toBeCloseTo(0.8);
	});
	it("retains only billboard poses across missed detections, including movement while the clip is hidden", () => {
		const graph = layerGraph({ width: 360, height: 640 });
		let face: FacePropSample | null = null;
		let shown = true;
		const effect = {
			graph,
			width: 360,
			height: 640,
			bytes: Buffer.from(
				"varying vec2 uv0; void main(){gl_FragColor=vec4(uv0,0.,1.);}"
			),
			readFace: () => face,
			visible: () => shown,
			texture: -2,
		};
		bodyFacePlane({
			...effect,
			placement: { space: "camera", offset: [0, 0, 0], scale: [1, 1] },
			matte: () => false,
			rest: [0, 0, -40],
		});
		bodyFacePlane({
			...effect,
			placement: { offset: [0, 0, 0], scale: [1, 1] },
		});
		function stamp() {
			return graph.timing({ seconds: 0, duration: 3, time: 0 });
		}
		const initial = stamp();
		expect(initial.readFloatLE(0)).toBeCloseTo(
			(40 * 360) / (640 * Math.sqrt(3))
		);
		expect(initial.readFloatLE(32)).toBe(0);
		shown = false;
		face = {
			points: Array.from({ length: 106 }, () => ({ x: 0, y: 0 })),
			camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 3, 5, -20],
		};
		expect(stamp().every((x) => x === 0)).toBe(true);
		shown = true;
		const active = stamp();
		expect(active.readFloatLE(0)).toBeCloseTo((20 * 9) / 32);
		face = null;
		const lost = stamp();
		expect(lost.subarray(0, 32)).toEqual(active.subarray(0, 32));
		expect(lost.readFloatLE(32)).toBe(0);
	});
});
