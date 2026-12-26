import { teleportGraph } from "./portrait-teleport.js";
import { silhouetteFlash } from "./portrait-flash.js";
import { layerGraph } from "./layer-composition.js";
import { deepGlow } from "./layer-footage-glow.js";
import { portraitCutout } from "./portrait-cutout.js";
import type { PORTRAIT_SURFACES } from "./portrait-surface-presets.js";

interface SurfaceInputs {
	profile: (typeof PORTRAIT_SURFACES)[number];
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}
export function portraitSurfaceGraph({
	profile,
	width,
	height,
	frameRate,
	values,
	shaders,
	script,
}: SurfaceInputs) {
	if (
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid portrait surface.");
	if (profile.layout === "teleport")
		return teleportGraph({ width, height, values, shaders, script });
	if (profile.layout === "flash")
		return silhouetteFlash({ width, height, values, shaders, script });
	const graph = layerGraph({ width, height });
	const subject = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[0],
		maskOnly: true,
	});
	const halo = deepGlow({
		graph,
		width,
		height,
		layer: subject,
		stages: shaders.slice(1),
		exposure: 1.2,
		radius: 200,
		quality: 0.17742059004934,
		iterations: 5,
		stepsMult: 0.5,
		downSample: 0.5,
		gamma: 1.5,
		softLightTint: [1, 0.58791583776474, 0.43686258792877],
	});
	graph.blend({ background: 0, foreground: halo, mode: "screen" });
	return { ...graph, indices: () => ({ streams: [], clips: [] }) };
}
