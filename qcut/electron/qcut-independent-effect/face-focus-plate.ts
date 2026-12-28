import { faceLayer } from "./face-layer.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { Vec } from "./face-rotation.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { nearestAspect } from "./layer-layout.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

const apertures: Record<string, number> = {
	"1_1": 0.56,
	"9_16": 0.55,
	"16_9": 1,
	"4_3": 0.75,
};
export function focusPlacement({
	controls,
	aspect,
}: {
	controls: number[];
	aspect: number;
}) {
	if (controls.length !== 5 || !controls.every(Number.isFinite))
		throw new Error("Invalid focus plate controls.");
	const [size, horizontal, vertical, intensity, background] = controls;
	const ratio = nearestAspect({ aspect, choices: Object.keys(apertures) });
	// Lumi's shift sliders move the authored pivot in the roll plane before projection.
	const offset: Vec = [
		40 * (horizontal - 0.6),
		2 / 9 - (340 / 9) * (vertical - 0.6),
		1,
	];
	return {
		crop: ratio === "9_16" ? 1 : 2,
		aperture: apertures[ratio],
		scale: 15.2 * size,
		offset,
		intensity,
		background,
	};
}
export function focusPlateMaterial({
	graph,
	width,
	height,
	shaders,
	controls,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: Buffer[];
	controls: number[];
}) {
	if (shaders.length !== 3) throw new Error("Incomplete focus plate shaders.");
	const [cropShader, vertex, sprite] = shaders;
	const { crop, aperture, scale, offset, intensity, background } =
		focusPlacement({ controls, aspect: width / height });
	let face: FacePropSample | null = null;
	const circle = graph.stage({
		source: fragment({ bytes: cropShader }),
		inputs: { u_seqTexture: -1 },
		uniforms: {
			u_yFlip: 0,
			u_ScreenParams: screenParams({ width, height }),
			u_scale: [aperture, aperture],
			u_seqTexSize: [512, 512],
			u_cropType: crop,
			u_edgeType: 3,
			u_opacity: 1,
		},
	});
	const mask = faceLayer({
		graph,
		width,
		height,
		current: () => face,
		vertex,
		fragment: sprite,
		texture: circle,
		size: [width, height],
		scale,
		offset,
		rotateWithFace: "roll",
	});
	// Keep straight RGB even at zero coverage. The editor supplies the lower track.
	graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D sourceImage, focusMask;
 uniform float intensity, background;
 void main(){
 vec4 c = texture(sourceImage, vUv);
 float alpha = c.a*texture(focusMask, vUv).a*intensity;
 pixel=vec4(c.rgb, alpha+(1.-alpha)*c.a*background);
 }`,
		}),
		inputs: { sourceImage: 0, focusMask: mask },
		uniforms: { intensity, background },
	});
	return ({ sample }: { sample: FacePropSample | null }) => {
		face = sample;
		return [];
	};
}
