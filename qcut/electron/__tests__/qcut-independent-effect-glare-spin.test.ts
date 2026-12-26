// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	glareSpinGraph,
	spinEnvelope,
} from "../qcut-independent-effect/seek-glare-spin.js";

describe("glare sweep", () => {
	it.each([
		{
			seconds: 0.25,
			duration: 2,
			speed: 0.5,
			reverse: false,
			radial: 0.603202581,
			spin: 0.821688473,
		},
		{
			seconds: 1 / 24,
			duration: 4,
			speed: 0.5,
			reverse: false,
			radial: 0.9184044,
			spin: 0.978051305,
		},
		{
			seconds: 0.25,
			duration: 2,
			speed: 1,
			reverse: true,
			radial: 0.0141962208,
			spin: 0.050555069,
		},
	])("tracks the two native envelopes at $seconds s ($reverse)", ({
		radial,
		spin,
		...frame
	}) => {
		expect(
			Math.fround(spinEnvelope({ ...frame, rotation: false }))
		).toBeCloseTo(radial, 6);
		expect(Math.fround(spinEnvelope({ ...frame, rotation: true }))).toBeCloseTo(
			spin,
			6
		);
	});
	it("holds speed zero and clamps long seeks on both sides of the switch", () => {
		for (const reverse of [false, true]) {
			const frame = { duration: 4, speed: 0, reverse, rotation: true };
			expect(spinEnvelope({ ...frame, seconds: 120 })).toBeCloseTo(
				reverse ? 0 : 1,
				6
			);
			expect(spinEnvelope({ ...frame, seconds: 120, speed: 1 })).toBeCloseTo(
				reverse ? 1 : 0,
				6
			);
		}
	});
	it("reuses the radial time around the LUT sweep", () => {
		const fragment = Buffer.from(
			"uniform float progressIntensity; void main(){ gl_FragColor=vec4(progressIntensity); }"
		);
		const graph = glareSpinGraph({
			width: 1920,
			height: 1080,
			values: [0.75, 0.1, 0.75, 0.2],
			data: {
				fragment,
				stages: [fragment],
				animation: undefined,
				kernel: undefined,
				kernelVertex: undefined,
				textures: [],
			},
		});
		const [first, sweep, last] = graph.passes;
		expect(first.uniforms).toMatchObject({ factor: 4, sampleCount: 16 });
		expect(sweep.uniforms).toMatchObject({
			factor: 2.25,
			stepValue: 1.25,
			filterIntensity: 0.2,
		});
		expect(sweep.inputs).toEqual({ inputImageTexture: 1, filterTexture: -1 });
		expect(last.inputs).toEqual({ inputImageTexture: 2 });
		const frame = { time: 1 / 8, duration: 2, seconds: 0.25 };
		const sample = graph.timing(frame);
		expect(sample.readFloatLE(0)).toBeCloseTo(0.603202581, 6);
		expect(sample.readFloatLE(32)).toBeCloseTo(0.821688473, 6);
		expect(sample.readFloatLE(64)).toBe(sample.readFloatLE(0));
		graph.timing({ ...frame, seconds: 1.8 });
		expect(graph.timing(frame)).toEqual(sample);
	});
});
