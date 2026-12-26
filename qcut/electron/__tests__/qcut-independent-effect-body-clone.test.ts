import { describe, expect, it } from "vitest";
import {
	cloneAnchor,
	cloneMotion,
	bodyCloneGraph,
} from "../qcut-independent-effect/body-clone.js";
function body() {
	const points = Array.from({ length: 18 }, () => ({
		x: 0.5,
		y: 0.6,
		score: 0.2,
		valid: false,
	}));
	return { rect: { x: 0, y: 0, width: 1, height: 1 }, points };
}
describe("pose-driven clones", () => {
	it("prioritizes feet over knees, hips and neck and ignores clipped joints", () => {
		const pose = body();
		expect(cloneAnchor({ pose: null })).toBeUndefined();
		expect(cloneAnchor({ pose })).toBeUndefined();
		for (const [i, x] of [
			[1, 0.2],
			[8, 0.3],
			[12, 0.4],
			[10, 0.5],
		]) {
			pose.points[i] = { ...pose.points[i], x, valid: true };
			expect(cloneAnchor({ pose })).toEqual({ x, y: 0.6 });
		}
		pose.points[13] = { ...pose.points[10], x: 0.25, y: 0.2 };
		expect(cloneAnchor({ pose })).toEqual({ x: 0.375, y: 0.4 });
		pose.points[10].x = 1;
		pose.points[13].y = 0;
		expect(cloneAnchor({ pose })).toEqual({ x: 0.4, y: 0.6 });
	});
	it("keeps a stable center and mirrored offsets on entry and exit", () => {
		const motion = cloneMotion({ values: [1, 0.2, 0.5, 0.75, 0.25] });
		const pose = body();
		pose.points[9].valid = true;
		expect(motion.count).toBe(4);
		expect(motion.alpha).toBe(0.75);
		const position = ({
			seconds,
			duration = 2,
		}: {
			seconds: number;
			duration?: number;
		}) => motion.transform({ pose, seconds, duration });
		expect(position({ seconds: 0 })[3]).toBe(0);
		expect(position({ seconds: 0.25 })[3]).toBeCloseTo(0.25);
		expect(position({ seconds: 1.75 })).toEqual(position({ seconds: 0.25 }));
		expect(position({ seconds: 1 })[2]).toBeCloseTo(0);
		expect(position({ seconds: 1 })[3]).toBeCloseTo(0.5);
		expect(position({ seconds: 0, duration: 0.1 })[3]).toBeCloseTo(0.5);
		expect(
			motion.transform({ pose: null, seconds: 0.25, duration: 3 })
		).toEqual([-1, -1, 0, 0]);
	});
	it("respects the minimum and maximum copy counts", () => {
		expect(cloneMotion({ values: [0, 0, 0, 0, 0] }).count).toBe(3);
		expect(cloneMotion({ values: [] }).count).toBe(5);
	});
	it("requires tracking and snaps coverage before sampling the cutout", () => {
		const settings = {
			values: [],
			width: 1080,
			height: 1920,
			shaders: [
				Buffer.from(
					"varying vec2 v_uv;void main(){ gl_FragColor=vec4(v_uv,0.,1.); }"
				),
			],
		};
		expect(() => bodyCloneGraph(settings)).toThrow(/skeleton/);
		const graph = bodyCloneGraph({ ...settings, readPose: () => null });
		expect(graph.passes).toHaveLength(2);
		expect(graph.passes[1].source).toContain(
			"xy.x<lo.x||xy.x>=hi.x||xy.y<=lo.y||xy.y>hi.y"
		);
	});
});
