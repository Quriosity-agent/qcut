// @vitest-environment node
import { describe, it, expect } from "vitest";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { historyStep } from "../qcut-independent-effect/seek-graph.js";

const step = `#version 410 core
uniform sampler2D inputTex;
out vec4 pixel;
void main(){
 pixel=texelFetch(inputTex,ivec2(0),0)+vec4(1./255.,0.,0.,0.);
}`;
const combine = `#version 410 core
uniform sampler2D early,late,past;
out vec4 pixel;
void main(){
 pixel=vec4(texelFetch(early,ivec2(0),0).r,
            texelFetch(late,ivec2(0),0).r,
            texelFetch(past,ivec2(0),0).r,1.);
}`;

async function branchSession({
	count,
	size,
	history,
}: {
	count: number;
	size: number;
	history: boolean;
}) {
	const advance = historyStep({ frameRate: 24 });
	const chain = Array.from({ length: count }, (_, index) => ({
		width: size,
		height: size,
		source: step,
		inputs: { inputTex: index },
		uniforms: {},
	}));
	const merge = {
		source: combine,
		uniforms: {},
		inputs: { early: 2, late: count, ...(history ? {} : { past: 0 }) },
		...(history ? { history: { past: { cache: 0, age: 1 } } } : {}),
	};
	const session = openFrameWorker({
		file: await lumiBinary(),
		width: 1,
		height: 1,
		signal: new AbortController().signal,
		pixels: [],
		material: {
			textures: [],
			passes: [...chain, merge],
			...(history ? { history: [{ source: 3, depth: 1, stride: 1 }] } : {}),
		},
		prepare: (frame) =>
			history
				? Buffer.concat([Buffer.alloc(16), Buffer.of(advance(frame))])
				: Buffer.alloc(16),
	});
	return {
		close: session.close,
		draw: async ({ frame, red }: { frame: number; red: number }) =>
			Array.from(
				await session.draw({
					seconds: frame / 24,
					duration: 2,
					input: Buffer.of(red, 0, 0, 255),
				})
			),
	};
}
describe.skipIf(process.platform !== "darwin")(
	"multipass target lifetimes",
	() => {
		it("keeps a fork alive while recycling a chain larger than the storage budget", async () => {
			// Without reuse, these intermediates alone occupy 544 MiB.
			const session = await branchSession({
				count: 34,
				size: 2048,
				history: false,
			});
			try {
				expect(await session.draw({ frame: 0, red: 11 })).toEqual([
					13, 45, 11, 255,
				]);
				expect(await session.draw({ frame: 1, red: 25 })).toEqual([
					27, 59, 25, 255,
				]);
			} finally {
				await session.close();
			}
		}, 90000);
		it("retains a history source beyond its last same-frame consumer", async () => {
			const session = await branchSession({ count: 7, size: 1, history: true });
			try {
				expect(await session.draw({ frame: 0, red: 10 })).toEqual([
					12, 17, 10, 255,
				]);
				expect(await session.draw({ frame: 1, red: 40 })).toEqual([
					42, 47, 13, 255,
				]);
				expect(await session.draw({ frame: 1, red: 50 })).toEqual([
					52, 57, 13, 255,
				]);
				expect(await session.draw({ frame: 6, red: 90 })).toEqual([
					92, 97, 90, 255,
				]);
			} finally {
				await session.close();
			}
		}, 90000);
	}
);
