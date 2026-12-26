import { spawnSync } from "node:child_process";
import { describe, it, expect, beforeAll } from "vitest";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";

const source = `#version 410 core
uniform sampler3D lut;
uniform sampler2D base;
out vec4 pixel;
void main(){
 vec4 c=texelFetch(base,ivec2(gl_FragCoord.xy),0);
 pixel=vec4(texture(lut,c.rgb*.5+.25).rgb,c.a);
}`;
function run({
	file,
	texture = {},
	payload = Buffer.alloc(0),
}: {
	file: string;
	texture?: {
		width?: number;
		height?: number;
		stream?: boolean;
		yuv420p?: boolean;
		packed?: boolean;
	};
	payload?: Buffer;
}) {
	const descriptor = Buffer.from(
		JSON.stringify({
			width: 2,
			height: 2,
			textures: [{ width: 2, height: 2, rgbCube: true, ...texture }],
			passes: [{ source, inputs: { base: 0, lut: -1 }, uniforms: {} }],
		})
	);
	const length = Buffer.alloc(4);
	length.writeUInt32LE(descriptor.length);
	return spawnSync(file, [], {
		input: Buffer.concat([length, descriptor, payload]),
		timeout: 10000,
	});
}

describe.runIf(process.platform === "darwin")(
	"independent RGB cube worker",
	() => {
		let file: string;
		beforeAll(async () => {
			file = await lumiBinary();
		}, 120000);
		it("interpolates red-fastest RGB and reuses the cube across frames", () => {
			const cube = Buffer.alloc(2 ** 3 * 3 * 4);
			for (let index = 0; index < 8; index++) {
				const start = 12 * index;
				cube.writeFloatLE((index >> 2) & 1, start);
				cube.writeFloatLE(index & 1, start + 4);
				cube.writeFloatLE((index >> 1) & 1, start + 8);
			}
			const pixels = Buffer.from([
				255, 0, 0, 255, 70, 112, 88, 255, 64, 128, 255, 255, 0, 0, 0, 255,
			]);
			const clock = Buffer.alloc(16);
			const output = run({
				file,
				payload: Buffer.concat([cube, clock, pixels, clock, pixels]),
			});
			expect(output.status).toBe(0);
			const expected = Buffer.from([
				0, 255, 0, 255, 88, 70, 112, 255, 255, 64, 128, 255, 0, 0, 0, 255,
			]);
			expect(output.stdout).toEqual(Buffer.concat([expected, expected]));
			expect(run({ file, payload: cube.subarray(1) }).status).toBe(5);
		});
		it("rejects non-cubic sizes, incompatible streams and oversized allocations before reading", () => {
			for (const texture of [
				{ width: 1, height: 1 },
				{ height: 3 },
				{ width: 129, height: 129 },
				{ stream: true },
				{ yuv420p: true },
				{ packed: true },
			]) {
				expect(run({ file, texture }).status).toBe(15);
			}
		});
	}
);
