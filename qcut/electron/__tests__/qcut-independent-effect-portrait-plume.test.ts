// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	plumeControls,
	plumeGraph,
} from "../qcut-independent-effect/portrait-plume.js";
import { PORTRAIT_PLUMES } from "../qcut-independent-effect/portrait-plume-presets.js";

const [edge, fire] = PORTRAIT_PLUMES;
const shaders = [
	"uniform sampler2D inputImageTextureLast,bgMask;void main(){gl_FragColor=texture2D(inputImageTextureLast,vec2(0.));}",
	"uniform sampler2D noiseTex,sourceTex1;uniform int imageWidth;uniform int imageHeight;void main(){}",
	"void main(){}",
	"uniform float uTime;void main(){}",
	"void main(){}",
].map((text) => Buffer.from(text));

describe("colored plume solver", () => {
	it("maps motion strength and palette independently", () => {
		expect(plumeControls({ profile: fire, values: [] })).toMatchObject({
			motion: 0.155,
			glow: 1,
		});
		const quiet = plumeControls({ profile: fire, values: [0, 0.5] });
		expect(quiet.motion).toBeCloseTo(0.0155);
		expect(quiet.glow).toBeCloseTo(0.55);
		expect(plumeControls({ profile: edge, values: [] })).toEqual({
			motion: 0.555,
			glow: 1,
			strength: 3.2,
			opacity: -2.29,
		});
		expect(() =>
			plumeControls({ profile: fire, values: [Number.NaN, 1] })
		).toThrow(RangeError);
		expect(() => plumeControls({ profile: fire, values: [0.5, -0.5] })).toThrow(
			RangeError
		);
	});
	it("binds the first two captures to different motion sources and resets after a seek", () => {
		for (const profile of PORTRAIT_PLUMES) {
			const graph = plumeGraph({
				profile,
				width: 1080,
				height: 1920,
				values: [],
				shaders,
			});
			const [motion, solver, energy, flow, , , previous] = graph.passes;
			expect([
				motion.width,
				solver.width,
				energy.width,
				flow.width,
				previous.width,
			]).toEqual([360, 360, 540, 540, 360]);
			expect(solver.source).toContain("imageWidth=1080");
			expect(graph.history.map((x) => x.source)).toEqual([7, 3, 4]);
			const gate = [0, 2, 1, 2, 2, 0].map((change) => {
				const timing = graph.historyTiming({
					seconds: 0,
					duration: 10,
					change,
				});
				return timing.readFloatLE(motion.clockSlot * 32 + 4);
			});
			expect(gate).toEqual(
				profile === edge ? [1, 0, 0, 1, 1, 1] : [1, 1, 1, 1, 1, 1]
			);
		}
	});
});
