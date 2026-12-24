// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { turnPaper } from "../qcut-independent-effect/layer-page-turn.js";
import { paperGraph, isPaper } from "../qcut-independent-effect/layer-paper.js";
import { LAYER_PAPER_PRESETS } from "../qcut-independent-effect/layer-paper-presets.js";
const page = Buffer.from(
	"uniform sampler2D u_frontTex; uniform vec2 u_inFoldPosition; void main(){ gl_FragColor=texture2D(u_frontTex,u_inFoldPosition); }"
);
const fold = Buffer.from(`
float lineLength(vec3 _p1){
 return sqrt((_p1.x * _p1.x) + (_p1.y * _p1.y));
}
`);
const aa = Buffer.from(
	"float QUALITY[4]; QUALITY[0]=1.;QUALITY[1]=2.;QUALITY[2]=4.;for(int i=2;i<6;i++){}"
);
const empty = Buffer.alloc(0);
const animation = Buffer.from(
	"local ae_keyframes={" +
		[205, 219, 65]
			.map(
				(id, i) =>
					`["LumiPageTurn_${id}-effect0#inFoldPosition#vector"]={{{0,0,1,1},{0,3},{{${i},0},{${i},1}}}}`
			)
			.join(",") +
		"}"
);
const canvas = { width: 320, height: 180 };
describe("paper layers", () => {
	it("keeps three moving folds tied to their authored front plates and shadows", () => {
		const [preset] = LAYER_PAPER_PRESETS;
		expect(isPaper(preset.kind)).toBe(true);
		expect(preset.textures.map((p) => p.name)).toEqual([
			"bai04.png",
			"bai07.png",
			"bai01.png",
			"defaultMask.png",
		]);
		const graph = paperGraph({
			...canvas,
			animation,
			stages: [page, empty, empty, empty, aa, empty],
		});
		const folds = graph.passes.filter((p) => "u_frontTex" in p.inputs);
		expect(folds.map((p) => p.inputs.u_frontTex)).toEqual([-1, -2, -3]);
		expect(folds.map((p) => p.uniforms.u_foldRadius)).toEqual([
			0.12, 0.09, 0.3,
		]);
		expect(
			graph.passes.filter((p) => p.inputs.u_shadowMaskTexture === -4)
		).toHaveLength(3);
		expect(
			graph.passes
				.filter((p) => "u_seqTexture" in p.inputs)
				.map((p) => p.uniforms.u_scale)
		).toEqual([
			[1, 1],
			[1, 1],
			[1.18, 1.18],
		]);
		const clock = graph.timing({ seconds: 1.5, time: 1.5, duration: 3 });
		for (const [i, p] of folds.entries()) {
			expect(p.source).toContain("paperFront(");
			expect(clock.readFloatLE(p.clockSlot * 32)).toBe(i);
			expect(clock.readFloatLE(p.clockSlot * 32 + 4)).toBeCloseTo(0.5, 2);
		}
	});
	it("flips only static textures and rejects an unrecognized sampler", () => {
		const graph = layerGraph(canvas);
		const plan = {
			graph,
			back: 0,
			corner: [0, 1],
			radius: 0.15,
			fold: () => [0.5, 0.6],
		};
		expect(() => turnPaper({ ...plan, bytes: empty, front: -1 })).toThrow(
			/front/
		);
		turnPaper({
			...plan,
			bytes: Buffer.concat([fold, page]),
			front: 0,
			classic: 1,
		});
		expect(graph.passes[0].source).toContain("sqrt(dot(_p1.xy, _p1.xy))");
		expect(graph.passes[0].source).not.toContain("paperFront(");
		expect(graph.passes[0].uniforms.u_classicUi).toBe(1);
		expect(graph.passes[1].source).toContain("texelFetch");
	});
});
