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

it.skipIf(process.platform !== "darwin")(
	"uploads video textures before each mapped frame and preserves prior readbacks",
	async () => {
		const width = 513;
		const height = 259;
		const input = Buffer.alloc(width * height * 4);
		const frame = ({ value }: { value: number }) =>
			Buffer.from([value, 83, 165, 255]);
		const session = openFrameWorker({
			file: await lumiBinary(),
			width,
			height,
			signal: new AbortController().signal,
			material: {
				textures: [{ width: 1, height: 1, stream: true }],
				passes: [
					{
						source: `#version 410 core
uniform sampler2D image, video;
out vec4 pixel;
void main(){
 pixel=texelFetch(video,ivec2(0),0);
 pixel.g=texelFetch(image,ivec2(gl_FragCoord.xy),0).g;
}`,
						inputs: { image: 0, video: -1 },
						uniforms: {},
					},
				],
			},
			pixels: [],
			prepare: async ({ seconds }) =>
				seconds === 2
					? [Buffer.alloc(17)]
					: [Buffer.alloc(16), Buffer.of(1), frame({ value: seconds + 1 })],
		});
		const draw = ({ seconds }: { seconds: number }) => {
			input.fill(seconds + 12);
			return session.draw({ input, seconds, duration: 3 });
		};
		try {
			const first = await draw({ seconds: 0 });
			const second = await draw({ seconds: 1 });
			const third = await draw({ seconds: 2 });
			const verify = ({
				pixels,
				red,
				green,
			}: {
				pixels: Uint8Array;
				red: number;
				green: number;
			}) => {
				const expected = Buffer.alloc(
					input.length,
					Buffer.from([red, green, 165, 255])
				);
				expect(expected.equals(pixels)).toBe(true);
			};
			verify({ pixels: first, red: 1, green: 12 });
			verify({ pixels: second, red: 2, green: 13 });
			verify({ pixels: third, red: 2, green: 14 });
		} finally {
			await session.close();
		}
	},
	60000
);

function resizingSession({
	file,
	limit = 11,
}: {
	file: string;
	limit?: number;
}) {
	const width = 11,
		height = 7;
	const graph = layerGraph({ width, height });
	const resize = graph.stage({
		clockSize: true,
		source: `#version 410 core
out vec4 pixel;
void main(){pixel=vec4(gl_FragCoord.xy/255.,0.,1.);}`,
		inputs: {},
		uniforms: {},
		clock: ({ seconds }) => [
			0,
			0,
			0,
			0,
			0,
			0,
			seconds === 0 ? 3 : limit,
			seconds === 0 ? 2 : height,
		],
	});
	graph.stage({
		source: `#version 410 core
uniform sampler2D src;
out vec4 pixel;
void main(){
 ivec2 size=textureSize(src,0);
 pixel=vec4(vec2(size)/255.,texelFetch(src,size-1,0).rg);
}`,
		inputs: { src: resize },
		uniforms: {},
	});
	const worker = openFrameWorker({
		file,
		width,
		height,
		signal: new AbortController().signal,
		material: {
			textures: [],
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.passes.length,
		},
		pixels: [],
		prepare: ({ seconds, duration }) =>
			graph.timing({ time: seconds, seconds, duration }),
	});
	const input = Buffer.alloc(width * height * 4);
	return {
		draw: ({ seconds }: { seconds: number }) =>
			worker.draw({ input, seconds, duration: 2 }),
		close: () => worker.close(),
	};
}
it.skipIf(process.platform !== "darwin")(
	"resizes the actual sampling surface on both forward and backward jumps",
	async () => {
		const session = resizingSession({ file: await lumiBinary() });
		try {
			const first = await session.draw({ seconds: 0 });
			const expanded = await session.draw({ seconds: 1 });
			const back = await session.draw({ seconds: 0 });
			expect([...first.subarray(0, 2)]).toEqual([3, 2]);
			expect([...expanded.subarray(0, 2)]).toEqual([11, 7]);
			expect(expanded[2]).toBeGreaterThan(first[2]);
			expect(back).toEqual(first);
		} finally {
			await session.close();
		}
	},
	60000
);

it.skipIf(process.platform !== "darwin")(
	"rejects empty, fractional and over-budget clock dimensions",
	async () => {
		const file = await lumiBinary();
		await Promise.all(
			[0, 1.25, 12].map(async (limit) => {
				const session = resizingSession({ file, limit });
				try {
					await expect(session.draw({ seconds: 1 })).rejects.toThrow();
				} finally {
					await session.close();
				}
			})
		);
	},
	60000
);
