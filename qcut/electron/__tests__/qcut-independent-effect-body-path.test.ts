import { describe, expect, it } from "vitest";
import { bodyPathGraph } from "../qcut-independent-effect/body-path.js";
import { BODY_PATHS } from "../qcut-independent-effect/body-path-presets.js";

const palette = "local ColorLUT = {\n{0, 1, 0}, {0.5, 0, 1}, {1, 1, 1},\n}";
const stroke = Buffer.from(`#version 300 es
uniform mediump int u_lineCount;
in vec2 v_p;
void main(){vec2 param_2 = v_p;}`);
const shaders = [stroke, stroke, Buffer.from("label"), Buffer.from("box")];

function createGraph({
	values = [],
	script = palette,
}: {
	values?: number[];
	script?: string;
} = {}) {
	const pose = {
		points: Array.from({ length: 18 }, (_, i) => ({
			x: (i + 1) / 20,
			y: 0.25,
			score: 1,
			valid: true,
		})),
		rect: { x: 0, y: 0, width: 1, height: 1 },
	};
	let visible = true;
	const graph = bodyPathGraph({
		width: 1080,
		height: 1920,
		profile: BODY_PATHS[0],
		readPose: () => (visible ? pose : null),
		script: Buffer.from(script),
		shaders,
		values,
	});
	function draw({ index }: { index: number }) {
		const seconds = index / 24;
		graph.update({ seconds });
		return graph.timing({ seconds, time: seconds, duration: 3 });
	}
	return {
		graph,
		draw,
		exit: () => {
			visible = false;
		},
	};
}

describe("motion path layers", () => {
	it("reads palette stops from the package while the labels keep the first color", () => {
		const { graph } = createGraph({ values: [0.4, 0.5, 0.5] });
		const [curves, lines, boxes, labels] = graph.passes;
		expect(curves.uniforms.u_strokeColor).toEqual([0.5, 0, 1, 1]);
		expect(lines.uniforms.u_strokeColor).toEqual(curves.uniforms.u_strokeColor);
		expect(labels.uniforms.u_charColor).toEqual([0, 1, 0, 1]);
		expect(boxes.mesh?.instances).toBe(18);
		expect(labels.mesh?.instances).toBe(18);
		expect(graph.passes.map((pass) => pass.inputs)).toEqual([
			{ canvas: 0 },
			{ canvas: 1 },
			{ qParticleBase: 2 },
			{ qParticleBase: 3 },
		]);
		expect(createGraph().graph.passes[0].uniforms.u_strokeColor).toEqual([
			1, 1, 1, 1,
		]);
	});
	it.each([
		"",
		"local ColorLUT = {\n{0,1,2}\n}",
	])("rejects an invalid table", (script) => {
		expect(() => createGraph({ script })).toThrow("Invalid path palette");
	});
	it("populates both vector tracks once per frame and clears all instances after tracking loss", () => {
		const { graph, draw, exit } = createGraph({ values: [1, 1, 0] });
		const offset = graph.clockSlots * 32;
		for (let index = 0; index < 5; index++) {
			expect(
				draw({ index })
					.subarray(offset)
					.every((b) => b === 0)
			).toBe(true);
		}
		const active = draw({ index: 5 });
		expect(active.readFloatLE(0)).toBe(17);
		expect(active.readFloatLE(32)).toBe(17);
		expect(active.readFloatLE(offset + 4)).toBe(480);
		expect(active.readFloatLE(offset + (34 + 17 + 18) * 16 + 4)).toBe(480);
		exit();
		const empty = draw({ index: 6 });
		expect(empty.readFloatLE(0)).toBe(0);
		expect(empty.readFloatLE(32)).toBe(0);
		expect(empty.subarray(offset).every((b) => b === 0)).toBe(true);
	});
});
