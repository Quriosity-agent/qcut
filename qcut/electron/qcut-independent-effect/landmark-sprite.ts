import { imagePlanes } from "./plane-sampling.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { rotateYXZ } from "./face-rotation.js";
import {
	projectFacePlane,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { seekFaceTime } from "./seek-face.js";
import { streamIndex } from "./seek-stream.js";

interface Canvas {
	width: number;
	height: number;
}
interface Placement extends Canvas {
	sample: FacePropSample;
	anchor: number;
	tilt: number;
	strip: Canvas;
	offset: [number, number, number];
	scale: number;
}
const pivotDepth = 4.9999542;
export function landmarkSprite({
	sample,
	width,
	height,
	strip,
	anchor,
	tilt,
	offset,
	scale,
}: Placement) {
	const { pitch = 0, yaw = 0, roll = 0, points } = sample;
	const pivot = points[anchor];
	if (
		!pivot ||
		points.length !== 106 ||
		![pitch, yaw, roll, tilt, scale].every(Number.isFinite)
	)
		throw new RangeError("Invalid landmark sprite pose.");
	const size = landmarkRectangle({
		sample,
		width,
		height,
		compact: false,
	}).width;
	const unit = (pivotDepth * 9) / (16 * width);
	return projectFacePlane({
		width,
		height,
		strip,
		camera: {
			axes: rotateYXZ({ x: pitch, y: yaw, z: roll + tilt }),
			origin: [
				(pivot.x - width / 2) * unit,
				(height / 2 - pivot.y) * unit,
				-pivotDepth,
			],
		},
		placement: {
			scale: [scale * size, scale * size],
			offset: [size * offset[0], size * offset[1], size * offset[2]],
		},
	}).rows;
}

export function mouthPlane({
	sample,
	width,
	height,
	controls: [vertical, rotate, size],
}: Canvas & {
	sample: FacePropSample | null;
	controls: number[];
}) {
	if (!sample) return Array<number>(9).fill(0);
	const strip = { width: 321, height: 720 };
	const tilt = Math.PI / 180;
	const angle = (rotate - 0.5) * Math.PI;
	const scale = size + 0.3;
	// Rotate the layer about the lip anchor. Its vertical adjustment sits above the tilted child.
	const lift = vertical - 0.5;
	const localX = 0.00124 + (0.2 * scale * strip.width) / strip.height;
	const localY = 0.071105 - scale;
	const a = angle + tilt;
	return landmarkSprite({
		sample,
		width,
		height,
		anchor: 102,
		strip,
		tilt: a,
		scale,
		offset: [localX + lift * Math.sin(a), localY + lift * Math.cos(a), 0.2],
	});
}

export function mouthMaterial({
	graph,
	width,
	height,
	controls,
}: Canvas & { graph: LayerGraph; controls: number[] }) {
	let rows = Array<number>(9).fill(0);
	graph.stage({
		inputs: { base: 0, art: -1 },
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 3, sample: () => rows }],
		source: layerShader({
			body: `
   uniform sampler2D base,art;
   ${imagePlanes({ count: 1 })}
   void main(){
    pixel=texture(base,vUv);
    vec4 layer=projectedImage(art,0);
    pixel=layer+pixel*(1.-layer.a);
   }`,
		}),
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		rows = mouthPlane({ sample, width, height, controls });
		return [
			streamIndex({ seconds: seekFaceTime({ seconds }), frames: 34, fps: 16 }),
		];
	};
}
