// @vitest-environment node
import { expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

it.skipIf(process.platform !== "darwin")(
	"preserves row order and clock boundaries across odd multi-batch frames",
	async () => {
		const width = 1021;
		const height = 513;
		const graph = layerGraph({ width, height });
		graph.stage({
			source: `#version 410 core
uniform sampler2D image;
uniform vec4 qClock;
out vec4 pixel;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 pixel=texelFetch(image,p,0);
 if(p.y==0)pixel.r=qClock.x;
}`,
			inputs: { image: 0 },
			uniforms: {},
			clock: ({ seconds }) => [seconds],
		});
		const session = openFrameWorker({
			file: await lumiBinary(),
			width,
			height,
			signal: new AbortController().signal,
			material: {
				textures: [],
				passes: graph.passes,
				extendedClock: true,
				clockSlots: 1,
			},
			pixels: graph.geometry,
			prepare: ({ seconds, duration }) =>
				graph.timing({ time: seconds, seconds, duration }),
		});
		async function verify({ seconds }: { seconds: number }) {
			const input = Buffer.alloc(width * height * 4);
			for (let j = 0; j < input.length; j++)
				input[j] = (j * 17 + Math.floor(j / 4096) + seconds) % 256;
			const expected = Buffer.from(input);
			for (let j = input.length - width * 4; j < input.length; j += 4)
				expected[j] = seconds * 255;
			const output = await session.draw({ input, seconds, duration: 2 });
			expect(expected.equals(output)).toBe(true);
		}
		try {
			await verify({ seconds: 0 });
			await verify({ seconds: 1 });
		} finally {
			await session.close();
		}
	},
	60000
);
