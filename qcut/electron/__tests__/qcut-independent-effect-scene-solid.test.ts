// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	boxMatrix,
	cubeRotation,
	dollyPose,
} from "../qcut-independent-effect/scene-solid.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

function solidPass() {
	const points = new Float32Array([
		-1, -1, 1, 0, 3, -1, 1, 0, -1, 3, 1, 0, -1, -1, 0, 1, 3, -1, 0, 1, -1, 3, 0,
		1,
	]);
	return {
		geometry: {
			points: Buffer.from(points.buffer),
			indices: Buffer.from(new Uint16Array([0, 1, 2, 3, 4, 5]).buffer),
		},
		depthClear: "transparent" as const,
		inputs: { frame: 0 },
		uniforms: {},
		vertex: `#version 410 core
layout(location=0) in vec2 point;
layout(location=1) in vec2 color;
uniform vec4 qClock;
out vec2 tint;
void main(){
 tint=color;
 gl_Position=vec4(point,color.x>0.?qClock.x-.5:.75,1.);
}`,
		source: `#version 410 core
uniform sampler2D frame;
in vec2 tint;
out vec4 pixel;
void main(){pixel=texture(frame,vec2(.5))*vec4(tint,0.,1.);}`,
	};
}
describe("solid camera scenes", () => {
	it.each([
		0, 1, 2,
	])("finishes the turn on axis %i before returning home", (axis) => {
		const start = axis * 1000;
		expect(cubeRotation({ ms: start + 60 })).toEqual([1, 0, axis, 20]);
		const [x, y] = cubeRotation({ ms: start + 500 });
		expect(x).toBeCloseTo(Math.SQRT1_2, 7);
		expect(y).toBeCloseTo(Math.SQRT1_2, 7);
		expect(cubeRotation({ ms: start + 950 })).toEqual([1, 0, axis, 20]);
	});
	it("primes pending position, focus, rotation and camera in order", () => {
		const pose = dollyPose({ ms: 0 });
		expect(dollyPose({ ms: 10 })).toEqual(pose);
		const matrix = boxMatrix({ pose, dolly: true });
		expect(matrix[2]).toBeCloseTo(0.01474815, 6);
		expect(matrix[7]).toBeCloseTo(-0.001065, 4);
		expect(matrix[11]).toBeCloseTo(18.069824, 5);
	});
	it("holds the previous camera focus only at the handoff", () => {
		const previousMs = 750;
		expect(dollyPose({ ms: 805, previousMs })[7]).toBeGreaterThan(1);
		expect(dollyPose({ ms: 811, previousMs })).toEqual(dollyPose({ ms: 811 }));
		expect(dollyPose({ ms: 799, previousMs })).toEqual(dollyPose({ ms: 799 }));
	});
	it("rejects incompatible depth surfaces without consuming a stage or geometry", () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const pass = solidPass();
		for (const patch of [
			{ clockSize: true },
			{ sourceAlpha: true },
			{ geometry: undefined },
		]) {
			expect(() => graph.stage({ ...pass, ...patch })).toThrow(/depth/);
		}
		expect(graph.passes).toHaveLength(0);
		expect(graph.geometry).toHaveLength(0);
	});
});
it.skipIf(process.platform !== "darwin")(
	"clears the previous depth, hides the rear triangle and restores flat passes",
	async () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const layer = graph.stage({
			...solidPass(),
			clock: ({ seconds }) => [seconds],
		});
		graph.place({ layer });
		const session = openFrameWorker({
			file: await lumiBinary(),
			width: 4,
			height: 4,
			signal: new AbortController().signal,
			material: {
				textures: [],
				passes: graph.passes,
				extendedClock: true,
				clockSlots: 2,
			},
			pixels: graph.geometry,
			prepare: ({ seconds, duration }) =>
				graph.timing({ time: seconds, seconds, duration }),
		});
		const input = Buffer.alloc(64, 255);
		try {
			const front = Buffer.alloc(64, Buffer.from([255, 0, 0, 255]));
			expect(
				Buffer.from(await session.draw({ input, seconds: 0, duration: 2 }))
			).toEqual(front);
			expect(
				Buffer.from(await session.draw({ input, seconds: 1, duration: 2 }))
			).toEqual(front);
			expect(
				Buffer.from(await session.draw({ input, seconds: 1.5, duration: 2 }))
			).toEqual(Buffer.alloc(64, Buffer.from([0, 255, 0, 255])));
		} finally {
			await session.close();
		}
	},
	60000
);
