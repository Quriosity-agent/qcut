import { spiritGraph } from "./portrait-spirit.js";
import { alphaCut } from "./layer-alpha.js";
import { layerAnimation } from "./layer-animation.js";
import {
	type FrameTime,
	layerGraph,
	layerShader,
} from "./layer-composition.js";
import { kineticGlow } from "./layer-kinetic.js";
import { layerElapsed } from "./layer-session.js";
import type { PORTRAIT_COLLAGES } from "./portrait-collage-presets.js";
import { portraitCutout } from "./portrait-cutout.js";
import { sourceOverStage } from "./source-composite.js";

export interface CollageOptions {
	values?: readonly (number | undefined)[];
	width: number;
	height: number;
	shaders: readonly Buffer[];
	script: Buffer;
	profile: (typeof PORTRAIT_COLLAGES)[number];
}
export function collageTime({ seconds }: { seconds: number }) {
	return Math.min(3, layerElapsed({ seconds, speed: 1 }));
}
function tornGraph({ width, height, script, shaders }: CollageOptions) {
	const graph = layerGraph({ width, height });
	const curve = layerAnimation({ animation: script });
	const threshold = curve({ name: "LumiGlow_2534-effect0#threshold#number" });
	const opacity = curve({ name: "LumiLayer_2534-trs-blend#opacity#number" });
	const stamp = (f: FrameTime) => ({ time: collageTime(f) });
	const sheet = ({
		index,
		start,
		background,
	}: {
		index: number;
		start: number;
		background?: number;
	}) =>
		graph.place({
			layer: -2 - index,
			pose: (frame) => ({ opacity: Number(collageTime(frame) >= start) }),
			over: background === undefined ? undefined : { background },
		});
	const bottom = sheet({ index: 2, start: 1.04 });
	const middle = sheet({ index: 1, start: 0.52, background: bottom });
	const paper = sheet({ index: 0, start: 0.04, background: middle });
	const image = alphaCut({ graph, mask: paper, layer: 0 });
	const person = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[0],
		input: image,
	});
	const cut = graph.stage({
		source: layerShader({
			body: `uniform sampler2D person,paper;
     void main(){pixel=texture(person,vUv)*dot(texture(paper,vUv).rgb,vec3(.299,.587,.114));}`,
		}),
		inputs: { person, paper },
		uniforms: {},
	});
	const glow = kineticGlow({
		graph,
		width,
		height,
		stages: shaders.slice(1),
		layer: 0,
		radius: 50,
		targetScale: 0.1625,
		threshold: (f) => threshold(stamp(f)),
		intensity: () => 1,
	});
	const composite = graph.blend({
		background: cut,
		foreground: glow,
		opacity: (f) => opacity(stamp(f)) / 100,
	});
	graph.stage(sourceOverStage({ layer: composite }));
	return graph;
}

export function collageGraph(options: CollageOptions) {
	const { width, height, shaders, profile } = options;
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length
	)
		throw new RangeError("Invalid portrait collage material.");
	return profile.layout === "spirit"
		? spiritGraph(options)
		: tornGraph(options);
}
