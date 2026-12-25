import { createCubeProjection } from "./cube-projection.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

interface Size {
	width: number;
	height: number;
}
interface Settings extends Size {
	data: unknown;
	speed: number;
	textures: readonly Size[];
}

const fit = layerShader({
	body: `
uniform sampler2D image;
uniform vec2 span;
void main(){
 vec2 uv=(vUv-.5)/span+.5;
 pixel=any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(1)))?vec4(0):texture(image,uv);
}`,
});

const face = layerShader({
	body: `
uniform sampler2D img0,img1,img2,img3,under;
uniform float first;
void main(){
 vec4 base=first>0.?vec4(0):texture(under,vUv);
 float h=qClock.w-qClock.z;
 float t=(vUv.y-qClock.z)/h;
 float x=mix(qClock.x,qClock.y,t);
 if(abs(h)<1e-8 || t<0. || t>=1. || vUv.x<x || vUv.x>=1.-x){
  pixel=base;return;
 }
 float v=t*qExtra.x/mix(qExtra.y,qExtra.x,t);
 vec2 uv=vec2((vUv.x-x)/(1.-2.*x),v);
 vec4 fg;
 if(qExtra.z<.5) fg=texture(img0,uv);
 else if(qExtra.z<1.5) fg=texture(img1,uv);
 else if(qExtra.z<2.5) fg=texture(img2,uv);
 else fg=texture(img3,uv);
 pixel=fg+base*(1.-fg.a);
}`,
});

function validSize({ width, height }: Size) {
	return (
		Number.isInteger(width) &&
		Number.isInteger(height) &&
		width > 0 &&
		height > 0 &&
		width <= 4096 &&
		height <= 4096
	);
}

export function cubeGraph({ data, speed, textures, width, height }: Settings) {
	if (
		!validSize({ width, height }) ||
		textures.length !== 4 ||
		!textures.every(validSize)
	)
		throw new RangeError("Invalid cube stream dimensions");
	const canvas = { width: Math.round((720 * width) / height), height: 720 };
	if (!validSize(canvas)) throw new RangeError("Invalid cube composition size");
	if (!Number.isFinite(speed) || speed <= 0)
		throw new RangeError("Invalid cube speed");
	const project = createCubeProjection({ data });
	const graph = layerGraph({ width, height });
	const [img0, img1, img2, img3] = textures.map((size, index) => {
		const scale = Math.min(
			canvas.width / size.width,
			canvas.height / size.height
		);
		return graph.stage({
			...canvas,
			source: fit,
			inputs: { image: -index - 1 },
			uniforms: {
				span: [
					(size.width * scale) / canvas.width,
					(size.height * scale) / canvas.height,
				],
			},
		});
	});
	let previous = 0;
	let currentTime = -1;
	let poses: ReturnType<typeof project> = [];
	for (let index = 0; index < 4; index++) {
		previous = graph.stage({
			...canvas,
			source: face,
			inputs: { img0, img1, img2, img3, under: previous },
			uniforms: { first: Number(index === 0) },
			clock: ({ seconds }) => {
				if (currentTime !== seconds || !poses.length) {
					poses = project({ seconds, width, height, speed });
					currentTime = seconds;
				}
				const {
					slot,
					corners: [a, , , b],
				} = poses[index];
				return [a.x, b.x, a.y, b.y, a.depth, b.depth, slot];
			},
		});
	}
	// Streamed images arrive top down, while the base frame already uses the GL canvas orientation.
	graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D base,overlay;
 void main(){
 vec4 fg=texture(overlay,vec2(vUv.x,1.-vUv.y));
 pixel=fg+texture(base,vUv)*(1.-fg.a);
 }`,
		}),
		inputs: { base: 0, overlay: previous },
		uniforms: {},
	});
	return graph;
}

export async function openCubeStream({
	signal,
	readSlots,
	...options
}: Settings & {
	signal: AbortSignal;
	readSlots: (frame: { seconds: number }) => Promise<readonly Uint8Array[]>;
}) {
	const graph = cubeGraph(options);
	const { width, height } = options;
	const textures = options.textures.map(({ width, height }) => ({
		width,
		height,
		stream: true,
	}));
	const file = await lumiBinary();
	const refresh = Buffer.from([1]);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [],
		material: {
			textures,
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
		},
		prepare: async ({ seconds, duration }) => {
			const timing = graph.timing({ time: seconds, seconds, duration });
			const frames = await readSlots({ seconds });
			if (frames.length !== textures.length)
				throw new Error("Four cube frames required");
			const packets: Uint8Array[] = [timing];
			for (const [index, texture] of textures.entries()) {
				const frame = frames[index];
				if (
					!(frame instanceof Uint8Array) ||
					frame.byteLength !== texture.width * texture.height * 4
				)
					throw new Error("Invalid cube frame size");
				packets.push(refresh, frame);
			}
			return packets;
		},
	});
}
