// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { PLAYER_BANDS } from "../qcut-independent-effect/player-spectrum.js";
import {
	playerPoints,
	playerTrace,
	playerTrack,
} from "../qcut-independent-effect/player-trace.js";

function boundarySpectrum() {
	const spectrum = new Float32Array(PLAYER_BANDS);
	spectrum.set([0.00904341973, 0.005, 0.0014605918, 0.02043106], 34);
	return spectrum;
}
describe("spectrum dot coverage", () => {
	it("retains the two-bin valley after extrema reduction", () => {
		const spectrum = boundarySpectrum();
		const points = playerPoints({ spectrum });
		const first = points.indexOf(spectrum[34]);
		expect(first).toBeGreaterThan(0);
		expect(points[first - 1]).toBe(Math.fround(34 / 46));
		expect(points[first + 2]).toBe(Math.fround(36 / 46));
		expect(points[first + 3]).toBe(spectrum[36]);
	});
	it.skipIf(process.platform !== "darwin")(
		"includes a dot exactly on the trace edge without expanding its neighbor",
		async () => {
			const size = { width: 2, height: 1 };
			const graph = layerGraph(size);
			const trace = graph.stage({
				source: playerTrace,
				samples: [playerTrack],
				width: 1000,
				height: 1000,
				inputs: {},
				uniforms: {},
			});
			graph.stage({
				source: `#version 410 core
uniform sampler2D trace;
out vec4 pixel;
void main(){
 pixel=texelFetch(trace,ivec2(227,502+int(gl_FragCoord.x)),0);
}`,
				inputs: { trace },
				uniforms: {},
			});
			const worker = openFrameWorker({
				...size,
				file: await lumiBinary(),
				signal: new AbortController().signal,
				pixels: [],
				material: {
					textures: [],
					passes: graph.passes,
					clockSlots: graph.clockSlots,
					extendedClock: true,
				},
				prepare: ({ seconds, duration, spectrum }) =>
					graph.timing({ seconds, time: seconds, duration, spectrum }),
			});
			const draw = async ({ spectrum }: { spectrum: Float32Array }) =>
				Array.from(
					await worker.draw({
						input: Buffer.alloc(8),
						seconds: 0,
						duration: 1,
						spectrum,
					})
				);
			try {
				const samples = await draw({ spectrum: boundarySpectrum() });
				expect(samples.slice(0, 4)).toEqual([191, 191, 191, 191]);
				expect(samples.slice(4)).toEqual([0, 0, 0, 0]);
				expect(
					await draw({ spectrum: new Float32Array(PLAYER_BANDS) })
				).toEqual(Array(8).fill(0));
			} finally {
				await worker.close();
			}
		},
		90000
	);
});
