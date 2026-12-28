import { seekSeconds } from "./effect-clock.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { COLOR_CYCLE } from "./portrait-parsing-preset.js";
import { openSegmentStream } from "./segment-stream.js";

interface Options {
	width: number;
	height: number;
	file: string;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	pixels: readonly Buffer[];
}

export function parsingGraph({
	values,
	width,
	height,
}: Pick<Options, "values" | "width" | "height">) {
	const speed = 0.5 + 1.5 * (values[0] ?? COLOR_CYCLE.defaultValue);
	const intensity = 2 * (values[1] ?? COLOR_CYCLE.secondaryDefault);
	const graph = layerGraph({ width, height });
	graph.stage({
		source: layerShader({
			body: `
uniform sampler2D scene, parts, palette;
void main(){
 vec4 src=texture(scene,vUv);
 vec2 region=texture(parts,vec2(vUv.x,1.-vUv.y)).rg;
 float mask=mod(qClock.x,3.)<1.?region.r:region.g;
 float hue=fract(.15*(vUv.y-vUv.x)+fract(.3*qClock.x));
 vec3 tint=texture(palette,vec2(hue,vUv.y)).rgb;
 vec3 overlay=mix(2.*src.rgb*tint,1.-2.*(1.-src.rgb)*(1.-tint),step(.5,src.rgb));
 pixel=vec4(mix(src.rgb,overlay,mask*qClock.y),src.a);
}`,
		}),
		inputs: { scene: 0, parts: -1, palette: -2 },
		uniforms: {},
		clock: ({ seconds }) => [seekSeconds({ seconds }) * speed, intensity],
	});
	return graph;
}

export async function openParsing({
	width,
	height,
	values,
	signal,
	file,
	pixels,
}: Options) {
	const graph = parsingGraph({ values, width, height });
	const mask = openSegmentStream({ width, height, mode: "parsing", signal });
	try {
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal,
			pixels,
			material: {
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				textures: [
					mask.texture,
					...COLOR_CYCLE.images.map(({ width, height }) => ({ width, height })),
				],
			},
			prepare: async ({ input, seconds, duration }) => [
				graph.timing({ time: seconds, seconds, duration }),
				Buffer.of(1),
				await mask.prepare({ input }),
			],
		});
		return {
			...worker,
			async close() {
				await Promise.all([worker.close(), mask.close()]);
			},
		};
	} catch (error) {
		await mask.close();
		throw error;
	}
}
