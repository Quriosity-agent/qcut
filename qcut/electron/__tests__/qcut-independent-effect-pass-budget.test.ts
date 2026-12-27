// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	layerGraph,
	layerShader,
} from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

const size = { width: 4, height: 4 };
const stamp = { seconds: 0, duration: 1, time: 0 };
const source = layerShader({
	body: `
uniform sampler2D layer;
void main(){pixel=texture(layer,vUv)+vec4(qClock.x,0.,0.,0.);}`,
});
function chain({ length }: { length: number }) {
	const graph = layerGraph(size);
	const add = () => {
		const layer = graph.passes.length;
		return graph.stage({
			source,
			inputs: { layer },
			uniforms: {},
			clock: () => [Number(layer === 71) / 255],
		});
	};
	for (let j = 0; j < length; j++) add();
	return { graph, add };
}
describe("effect pass and clock limits", () => {
	it("accepts 72 dependent stages and refuses an extra pass", () => {
		const { graph, add } = chain({ length: 72 });
		expect(graph.clockSlots).toBe(72);
		expect(graph.passes[71]).toMatchObject({
			clockSlot: 71,
			inputs: { layer: 71 },
		});
		const timing = graph.timing(stamp);
		expect(timing.length).toBe(72 * 32);
		expect(timing.readFloatLE(71 * 32)).toBeCloseTo(1 / 255, 8);
		expect(add).toThrow("Too many effect passes.");
		expect(graph.passes).toHaveLength(72);
	});
	it("reserves a separate clock for timed groups", () => {
		const { graph, add } = chain({ length: 70 });
		graph.during({ visible: () => true, render: add });
		expect(graph.passes).toHaveLength(71);
		expect(graph.passes[70].enabledSlot).toBe(71);
		expect(graph.timing(stamp).readFloatLE(71 * 32)).toBe(1);
		expect(add).toThrow();
		const full = chain({ length: 71 });
		expect(() =>
			full.graph.during({ visible: () => false, render: full.add })
		).toThrow("Invalid timed layer group.");
	});
	it.skipIf(process.platform !== "darwin")(
		"reads the last clock on a chain of pooled targets",
		async () => {
			const { graph } = chain({ length: 72 });
			const worker = openFrameWorker({
				...size,
				file: await lumiBinary(),
				signal: new AbortController().signal,
				material: {
					textures: [],
					passes: graph.passes,
					extendedClock: true,
					clockSlots: graph.clockSlots,
				},
				pixels: [],
				prepare: () => graph.timing(stamp),
			});
			try {
				const input = Buffer.alloc(64, 9);
				const actual = await worker.draw({ input, seconds: 0, duration: 1 });
				const expected = Buffer.alloc(64, Buffer.from([10, 9, 9, 9]));
				expect(Buffer.from(actual)).toEqual(expected);
			} finally {
				await worker.close();
			}
		},
		60000
	);
});
