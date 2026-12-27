// @vitest-environment node
import { beforeAll, describe, it, expect } from "vitest";
import {
	layerGraph,
	poseClock,
	type LayerGraph,
} from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { envelopeLayout } from "../qcut-independent-effect/layer-stack.js";
import {
	compositionTime,
	createPlateClock,
} from "../qcut-independent-effect/plate.js";
import { imageIndex } from "../qcut-independent-effect/layer-session.js";

const frame = { seconds: 1, duration: 3, time: 1 };
describe("layer timing and placement", () => {
	it("preserves the separately authored anchor and center in each aspect", () => {
		expect(envelopeLayout({ width: 1080, height: 1920 }).scale).toBe(1.4);
		expect(envelopeLayout({ width: 1920, height: 1080 }).front).toBeCloseTo(
			413 / 720
		);
		expect(envelopeLayout({ width: 100, height: 100 }).sparkles).toBeCloseTo(
			415 / 720
		);
		expect(envelopeLayout({ width: 200, height: 100 }).scale).toBe(1.14);
		expect(
			poseClock({ pose: { scale: 0, angle: 90, pivotX: 0, y: 0, opacity: 0 } })
		).toEqual([0, 0, 0.5, 0, 0, 0.5, Math.PI / 2, 0]);
	});
	it("keeps the snow intro out of subsequent loops and trims before priming", () => {
		const loopStart = 2.16129032258064;
		const clock = createPlateClock({
			profile: { fps: 30, frames: 90 },
			frameRate: 12,
			loopStart,
		});
		expect(clock({ seconds: 46 / 12 }).index).toBe(88);
		expect(clock({ seconds: 0 }).index).toBe(0);
		expect(clock({ seconds: 46 / 12 }).index).toBe(88);
		expect(
			compositionTime({ elapsed: 3, speed: 1, loopStart, cycle: 3 })
		).toBeCloseTo(loopStart);
		expect(
			compositionTime({ elapsed: 3.02, speed: 2, loopStart, cycle: 3 })
		).toBeGreaterThanOrEqual(loopStart);
		expect(() =>
			createPlateClock({ profile: { fps: 30, frames: 90 }, loopStart: 3 })
		).toThrow();
	});
	it("distinguishes held and repeating sequences at the end", () => {
		const opts = { time: 3, span: 3, frames: 75, fps: 25 };
		expect(imageIndex(opts)).toBe(74);
		expect(imageIndex({ ...opts, loop: true })).toBe(0);
		expect(imageIndex({ ...opts, time: 0 })).toBe(0);
	});
	it("isolates pass clocks and rejects invalid input references and nonfinite controls", () => {
		const graph = layerGraph({ width: 90, height: 160 });
		expect(() => graph.place({ layer: 1 })).toThrow();
		const a = graph.place({
			layer: -1,
			pose: ({ time }) => ({ x: time / 2, opacity: 0.25 }),
		});
		const b = graph.place({ layer: 0, pose: { angle: 90 } });
		graph.blend({ background: a, foreground: b, opacity: 0.75 });
		const bytes = graph.timing(frame);
		expect(bytes.byteLength).toBe(96);
		expect(bytes.readFloatLE(28)).toBe(0.25);
		expect(bytes.readFloatLE(56)).toBeCloseTo(Math.PI / 2);
		expect(bytes.readFloatLE(64)).toBe(0.75);
		graph.place({ layer: 1, pose: { x: Number.NaN } });
		expect(() => graph.timing(frame)).toThrow();
	});
});

const maxPasses = 72;

function deepComposition() {
	const graph = layerGraph({ width: 1, height: 1 });
	for (let index = 0; index < maxPasses; index++) {
		graph.place({
			layer: index,
			pose: { opacity: index === maxPasses - 1 ? 0.5 : 1 },
		});
	}
	return graph;
}

it("bounds the pass list and keeps the last glow clock distinct", () => {
	const graph = deepComposition();
	expect(() => graph.place({ layer: maxPasses })).toThrow(
		"Too many effect passes."
	);
	expect(graph.passes).toHaveLength(maxPasses);
	const clocks = graph.timing(frame);
	expect(clocks.length).toBe(maxPasses * 32);
	expect(clocks.readFloatLE(maxPasses * 32 - 4)).toBe(0.5);
});

function particlePair({ graph, base }: { graph: LayerGraph; base: number }) {
	return graph.stage({
		inputs: { qParticleBase: base },
		uniforms: {},
		geometry: {
			points: Buffer.alloc(64),
			indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
			instances: 2,
		},
		depthClear: "particles",
		vertex: `#version 410 core
 void main(){
  vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
  gl_Position=vec4(corner*2.-1.,0.,1.);
 }`,
		source: `#version 410 core
 out vec4 pixel;
 void main(){pixel=vec4(0.,0.,1.,1./3.);}`,
	});
}
it("only seeds particles from a preceding fixed-size pass of the same dimensions", () => {
	const graph = layerGraph({ width: 1, height: 1 });
	const base = graph.stage({
		source: "",
		inputs: {},
		uniforms: {},
		width: 2,
		height: 2,
	});
	const dynamic = graph.stage({
		source: "",
		inputs: {},
		uniforms: {},
		clockSize: true,
	});
	for (const id of [-1, 0, base, dynamic])
		expect(() => particlePair({ graph, base: id })).toThrow(/background/);
	expect(() =>
		graph.stage({
			source: "",
			inputs: { qParticleBase: base },
			uniforms: {},
			width: 2,
			height: 2,
		})
	).toThrow(/background/);
});

async function draw({
	graph,
	pixels,
	input = [32, 64, 96, 255],
}: {
	graph: LayerGraph;
	pixels: number[][];
	input?: number[];
}) {
	const session = openFrameWorker({
		width: 1,
		height: 1,
		signal: new AbortController().signal,
		file: await lumiBinary(),
		pixels: [...pixels.map((p) => Buffer.from(p)), ...graph.geometry],
		material: {
			textures: pixels.map(() => ({ width: 1, height: 1 })),
			passes: graph.passes,
			clockSlots: graph.passes.length,
			extendedClock: true,
		},
		prepare: ({ seconds, duration }) =>
			graph.timing({ seconds, duration, time: seconds }),
	});
	try {
		return Array.from(
			await session.draw({ ...frame, input: Buffer.from(input) })
		);
	} finally {
		await session.close();
	}
}

describe.skipIf(process.platform !== "darwin")("layer renderer", () => {
	// A source checkout compiles the GL helper on the first call.
	beforeAll(async () => {
		await lumiBinary();
	}, 90_000);

	it("retains the base and rounds after each overlapping particle", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		const base = graph.place({ layer: 0 });
		particlePair({ graph, base });
		const result = await draw({ graph, pixels: [], input: [27, 54, 81, 255] });
		expect(result).toEqual([12, 24, 178, 160]);
	});
	it("sends the final clock through a deep render graph", async () => {
		expect(
			await draw({
				graph: deepComposition(),
				pixels: [],
				input: [32, 64, 96, 254],
			})
		).toEqual([16, 32, 48, 127]);
	});
	it("uses the cubic soft-light shoulder below quarter intensity", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		graph.blend({ background: 0, foreground: -1, mode: "soft-light" });
		expect(await draw({ graph, pixels: [[255, 255, 0, 255]] })).toEqual([
			88, 128, 36, 255,
		]);
	}, 90000);
	it("mixes straight RGB and coverage independently under a translucent matte", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		graph.adjust({ background: 0, foreground: -1, mask: -2 });
		expect(
			await draw({
				graph,
				input: [16, 32, 48, 96],
				pixels: [
					[64, 16, 32, 128],
					[0, 0, 0, 128],
				],
			})
		).toEqual([37, 26, 42, 112]);
	}, 90000);
	it("multiplies coverage once for a transparent layer and an inverted alpha matte", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		const front = graph.place({ layer: -1 });
		graph.blend({
			background: 0,
			foreground: front,
			mask: { layer: -2, mode: "alpha-inverted" },
		});
		const actual = await draw({
			graph,
			pixels: [
				[64, 16, 32, 128],
				[0, 0, 0, 128],
			],
		});
		expect(actual).toEqual([56, 56, 88, 255]);
	}, 90000);
	it("samples a transformed layer and a canvas-space luma matte in a single pass", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		graph.place({
			layer: -1,
			pose: { angle: 25, opacity: 0.5 },
			over: { background: 0, mask: { layer: -2, mode: "luma" } },
		});
		expect(graph.passes).toHaveLength(1);
		expect(
			await draw({
				graph,
				pixels: [
					[128, 64, 32, 255],
					[128, 128, 128, 255],
				],
			})
		).toEqual([56, 64, 80, 255]);
	}, 90000);
	it("lets an empty transformed foreground reveal the background", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		graph.place({
			layer: -1,
			pose: { scale: 0 },
			over: { background: 0, mode: "soft-light" },
		});
		expect(await draw({ graph, pixels: [[255, 0, 0, 255]] })).toEqual([
			32, 64, 96, 255,
		]);
	}, 90000);
	it("keeps a shifted overlay outside its bounds without dimming the background", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		const front = graph.place({ layer: -1, pose: { x: 2 } });
		graph.blend({ background: 0, foreground: front, mode: "screen" });
		expect(await draw({ graph, pixels: [[255, 0, 0, 255]] })).toEqual([
			32, 64, 96, 255,
		]);
	}, 90000);
	it("applies independent opacity curves and addition before the UNORM write", async () => {
		const graph = layerGraph({ width: 1, height: 1 });
		const front = graph.place({ layer: -1, pose: { opacity: 0.5 } });
		graph.blend({
			background: 0,
			foreground: front,
			mode: "add",
			opacity: ({ time }) => time / 2,
		});
		expect(await draw({ graph, pixels: [[128, 64, 32, 255]] })).toEqual([
			64, 80, 104, 255,
		]);
	}, 90000);
});
