// @vitest-environment node
import { describe, expect, it } from "vitest";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { sharePassSources } from "../qcut-independent-effect/pass-sources.js";
const source = `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform sampler2D image;
uniform vec3 gain;
void main(){pixel=texture(image,vUv)*vec4(gain,1.);}`;
const original = {
	source,
	uniforms: { gain: [1, 0, 1] },
	inputs: { image: 0 },
};
const material = {
	textures: [],
	passes: [
		original,
		{ ...original, inputs: { image: 1 }, uniforms: { gain: [1, 1, 0] } },
	],
};
async function render({ passes }: { passes: object[] }) {
	const worker = openFrameWorker({
		width: 1,
		height: 1,
		material: { textures: [], passes },
		pixels: [],
		signal: new AbortController().signal,
		file: await lumiBinary(),
		prepare: () => Buffer.alloc(16),
	});
	try {
		return Array.from(
			await worker.draw({
				input: Buffer.from([80, 90, 100, 255]),
				seconds: 0,
				duration: 1,
			})
		);
	} finally {
		await worker.close();
	}
}
describe("independent effect fragment source references", () => {
	it("shares only exact duplicates without rewriting the graph", () => {
		const different = { ...original, source: source + "\n" };
		const passes = [...material.passes, different, original, different];
		const before = structuredClone(passes);
		const result = sharePassSources({ material: { passes, clockSlots: 2 } });
		expect(result).toEqual({
			passes: [
				original,
				{
					fragmentFrom: 0,
					inputs: { image: 1 },
					uniforms: { gain: [1, 1, 0] },
				},
				different,
				{
					fragmentFrom: 0,
					inputs: original.inputs,
					uniforms: original.uniforms,
				},
				{
					fragmentFrom: 2,
					inputs: different.inputs,
					uniforms: different.uniforms,
				},
			],
			clockSlots: 2,
		});
		expect(passes).toEqual(before);
	});
	it("leaves single shader materials and the frame protocol size limit intact", () => {
		expect(sharePassSources({ material: original })).toBe(original);
		expect(() =>
			openFrameWorker({
				file: "unused",
				width: 1,
				height: 1,
				material: { passes: [{ ...original, source: " ".repeat(131072) }] },
				signal: new AbortController().signal,
				pixels: [],
				prepare: () => Buffer.alloc(16),
			})
		).toThrow(/Oversized/);
	});
	it.skipIf(process.platform !== "darwin")(
		"keeps different uniforms for the same fragment above the uncompressed header limit",
		async () => {
			const passes = material.passes.map((p) => ({
				...p,
				source: source + " ".repeat(66000),
			}));
			expect(JSON.stringify({ passes }).length).toBeGreaterThan(131072);
			expect(await render({ passes })).toEqual([80, 0, 0, 255]);
		},
		90000
	);
	it.skipIf(process.platform !== "darwin")(
		"rejects forward, chained and ambiguous references",
		async () => {
			const ref = {
				inputs: { image: 0 },
				uniforms: original.uniforms,
				fragmentFrom: 0,
			};
			const invalid = [
				[ref],
				[original, ref, { ...ref, fragmentFrom: 1 }],
				[original, { ...ref, fragmentFrom: -1 }],
				[original, { ...ref, fragmentFrom: false }],
				[original, { ...ref, fragmentFrom: 0.5 }],
				[original, { ...ref, source: "other" }],
			];
			await Promise.all(
				invalid.map((passes) =>
					expect(render({ passes })).rejects.toThrow(/exited \(15\)/)
				)
			);
		},
		90000
	);
});
