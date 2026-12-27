import { landmarkRectangle } from "./face-rectangle.js";
import { seekSeconds } from "./effect-clock.js";
import { materialGlsl } from "./seek-graph.js";
import { layerShader } from "./layer-composition.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { panelSlotCount } from "./effect-landmarks.js";
import {
	panelSubjects,
	type CaptureFrame,
	type CaptureOptions,
} from "./face-capture.js";

export function mosaicRegion({
	sample,
	width,
	height,
	range,
}: {
	sample?: FacePropSample | null;
	width: number;
	height: number;
	range: number;
}) {
	if (!sample) return [0, 0, 0, 0];
	const rect = landmarkRectangle({ sample, width, height, compact: false });
	return [
		rect.x - 0.5 * range * rect.width,
		rect.y + (0.1 - 0.5 * range) * rect.height,
		rect.width * (1 + range),
		rect.height * (1 + range),
	];
}

export function mosaicMaterial({
	graph,
	width,
	height,
	controls: [range, size],
	shaders,
}: CaptureOptions) {
	if (shaders.length !== 1) throw new Error("Expected a single mosaic shader.");
	const source = materialGlsl({
		bytes: shaders[0],
		replace: { iTime: "qClock.x" },
	}).replace(/varying\s+vec2\s+uv[01]\s*;/g, "");
	const boxes = new Float32Array(panelSlotCount * 4);
	graph.stage({
		inputs: { inputImageTexture: 0 },
		uniforms: {
			grid_num: 50 - 30 * size,
			maskSize: 0.1,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
		},
		samples: [
			{ name: "boxes", width: 4, count: panelSlotCount, sample: () => boxes },
		],
		clock: ({ seconds }) => [seekSeconds({ seconds })],
		source: layerShader({
			body: `
#define texture2D texture
#define gl_FragColor tile
#define main drawTile
#define uv1 vUv
vec2 uv0;
vec4 tile;
${source}
#undef main
uniform vec4 boxes[${panelSlotCount}];
void main(){
 pixel=texture(inputImageTexture,vUv);
 for(int i=0;i<${panelSlotCount};i++){
  vec4 region=boxes[i];
  if(any(lessThanEqual(region.zw,vec2(0.))))continue;
  uv0=(vUv-region.xy)/region.zw;
  if(any(greaterThan(abs(uv0-.5),vec2(.5))))continue;
  drawTile();
  pixel=tile+pixel*(1.-tile.a);
 }
}`,
		}),
	});
	return ({ sample }: CaptureFrame) => {
		boxes.fill(0);
		for (const [index, subject] of panelSubjects({
			sample,
			width,
			height,
		}).entries()) {
			boxes.set(
				mosaicRegion({ sample: subject, width, height, range }),
				index * 4
			);
		}
		return [];
	};
}
