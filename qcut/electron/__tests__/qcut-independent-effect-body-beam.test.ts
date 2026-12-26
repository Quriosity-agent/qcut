import { describe, expect, it } from "vitest";
import { bodyBeamGraph } from "../qcut-independent-effect/body-beam.js";
import { BODY_BEAMS } from "../qcut-independent-effect/body-beam-presets.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";
import type { FacePropSample } from "../qcut-independent-effect/face-prop-transform.js";

const profile = BODY_BEAMS[0];
const input = {
	profile,
	width: 480,
	height: 640,
	values: [0.5, 0.5, 1],
	shaders: [
		Buffer.from(
			"uniform mediump mat4 u_bonePosArr;uniform vec4 u_enabled;varying vec2 uv;void main(){gl_FragData[0]=u_bonePosArr[0]*u_enabled.x;}"
		),
	],
};
const frame = { seconds: 0, time: 0, duration: 1 };
function pose({
	score = 0.875,
	valid = true,
}: {
	score?: number;
	valid?: boolean;
} = {}): BodyPose {
	return {
		rect: { x: 0, y: 0, width: 1, height: 1 },
		points: Array.from({ length: 18 }, (_, i) => ({
			x: i === 5 ? 0.75 : 0.25,
			y: 0.25,
			score,
			valid,
		})),
	};
}
const primary = {
	points: [
		{ x: 120, y: 160 },
		{ x: 360, y: 320 },
	],
};
describe("Two-subject beam placement", () => {
	it("uses a face before joints in each slot and disables lost slots at the next frame", () => {
		let face: FacePropSample | null = primary;
		let body: BodyPose | null = { ...pose(), secondary: pose() };
		const graph = bodyBeamGraph({
			...input,
			readFace: () => face,
			readPose: () => body,
		});
		expect(graph.passes[0].uniforms.u_Scale).toBe(0.5);
		expect(graph.passes[0].inputs).toEqual({ scene: 0, u_MainTex: -1 });
		expect(graph.passes[0].source).toContain("mat4(qClock,qExtra");
		function sample() {
			graph.update();
			const data = graph.timing(frame);
			return Array.from({ length: 8 }, (_, j) => data.readFloatLE(j * 4));
		}
		expect(sample()).toEqual([
			0.375,
			0.75,
			-0.375,
			0.75,
			0.1875,
			Math.fround(0.675),
			-0.1875,
			Math.fround(0.675),
		]);
		face = { ...primary, secondary: primary };
		expect(sample().slice(4)).toEqual([0.375, 0.75, -0.375, 0.75]);
		face = null;
		body = pose({ score: 0.5 });
		expect(sample()).toEqual([0, -8, 0, -8, 0, -8, 0, -8]);
		body = pose({ valid: false });
		expect(sample()[1]).toBe(-8);
		body = null;
		expect(sample()[1]).toBe(-8);
	});
	it("rejects missing inputs and invalid controls", () => {
		const trackers = { readFace: () => null, readPose: () => null };
		expect(() => bodyBeamGraph({ ...input })).toThrow(/trackers/);
		for (const bad of [
			{ values: [NaN] },
			{ height: 0.5 },
			{ shaders: [] },
			{ values: [-1] },
		]) {
			expect(() => bodyBeamGraph({ ...input, ...trackers, ...bad })).toThrow(
				RangeError
			);
		}
	});
});
