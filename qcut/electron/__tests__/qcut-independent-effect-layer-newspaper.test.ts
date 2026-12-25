// @vitest-environment node
import { describe, expect, it } from "vitest";
import { newspaperGraph } from "../qcut-independent-effect/layer-newspaper.js";
import { LAYER_NEWSPAPER_PRESETS } from "../qcut-independent-effect/layer-newspaper-presets.js";

const source = Buffer.from(
	"varying vec2 v_uv; void main(){gl_FragData[0]=vec4(v_uv,0.,1.);}"
);
const keys = Buffer.from(`local ae_keyframes = {
 ${[1511, 1559, 1661, 1717]
		.map(
			(id, i) => `['LumiPageTurn_${id}-effect0#inFoldPosition#vector'] = {
   {{.33,0,.25,1},{${i / 2},${i / 2 + 0.5}},{{0,1},{2,-1},{0,1},{2,-1}},{6415},{0}}
 },`
		)
		.join("\n")}
 ['LumiLayer_1717-trs-blend#p0_scale#vector'] = {
  {{.33,0,.25,1},{2,2.5},{{100,100,100},{222,222,100}},{6414},{0}}
 }
}`);
function makeGraph() {
	const [preset] = LAYER_NEWSPAPER_PRESETS;
	return newspaperGraph({
		width: 321,
		height: 181,
		stages: [preset.fragment, ...preset.stages].map(() => source),
		animation: keys,
	});
}
describe("newspaper composition", () => {
	it("fits four independently animated sheets in the worker and downsamples the dot and signal passes", () => {
		const graph = makeGraph();
		const [preset] = LAYER_NEWSPAPER_PRESETS;
		expect(graph.clockSlots <= 48).toBe(true);
		expect(
			graph.passes.filter((p) => p.inputs.u_frontTex !== undefined)
		).toHaveLength(4);
		expect(
			graph.passes.filter((p) => p.width).map((p) => [p.width, p.height])
		).toEqual(Array.from({ length: 6 }, () => [160, 90]));
		const used = new Set(
			graph.passes.flatMap((p) => Object.values(p.inputs)).filter((k) => k < 0)
		);
		expect(used).toEqual(new Set(preset.textures.map((_, i) => -1 - i)));
		expect(
			graph.passes
				.filter((p) => p.inputs.u_inputTexture !== undefined)
				.map((p) => p.uniforms.u_dotFreq)
		).toEqual([449, 149]);
		expect(
			graph.passes.filter((p) => p.inputs.u_seqTexture === -6)[0].uniforms
				.u_seqTexSize
		).toEqual([1024, 1536]);
	});
	it("drops the prior ink layers at the two authored boundaries and rewinds all fold clocks", () => {
		const graph = makeGraph();
		const sample = ({ time }: { time: number }) => {
			const bytes = graph.timing({ time, duration: 3, seconds: time });
			const values = graph.passes.map((p) =>
				bytes.readFloatLE(p.clockSlot * 32)
			);
			return {
				holds: values.filter(
					(_, i) => graph.passes[i].inputs.torn !== undefined
				),
				folds: values.filter(
					(_, i) => graph.passes[i].inputs.u_frontTex !== undefined
				),
				scale: values.at(-2),
			};
		};
		const first = sample({ time: 0 });
		expect(first.holds).toEqual([0, 1, 1]);
		expect(sample({ time: 1 / 3 }).holds).toEqual([0, 0, 1]);
		expect(sample({ time: 5 / 6 }).holds).toEqual([0, 0, 0]);
		expect(sample({ time: 1.25 }).folds.slice(0, 2)).toEqual([2, 2]);
		expect(sample({ time: 1.25 }).folds[3]).toBe(0);
		expect(sample({ time: 2.75 }).scale).toBeCloseTo(2.22, 5);
		expect(sample({ time: 0 })).toEqual(first);
	});
});
