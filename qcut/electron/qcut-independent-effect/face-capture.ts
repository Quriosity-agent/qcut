import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
	type Layout,
	type Basis,
} from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";
import { panelSlotCount } from "./effect-landmarks.js";
import { stretchOrder } from "./stretch-pass.js";

interface Canvas {
	width: number;
	height: number;
}
export interface CaptureOptions extends Canvas {
	graph: LayerGraph;
	controls: number[];
	shaders: Buffer[];
}
export interface CaptureFrame {
	sample: FacePropSample | null;
	seconds: number;
}

// Makeup, contour, and liquify draws share the detector's published order.
export function makeupSubjects({ sample }: Pick<CaptureFrame, "sample">) {
	if (!sample) return [];
	const peers = sample.peers ?? [];
	if (peers.length >= panelSlotCount)
		throw new RangeError("Too many makeup subjects.");
	return [sample, ...peers];
}

export function panelSubjects({
	sample,
	width,
	height,
}: Canvas & Pick<CaptureFrame, "sample">) {
	if (sample?.peers && sample.peers.length >= panelSlotCount)
		throw new RangeError("Too many panel subjects.");
	return stretchOrder({ sample, width, height });
}

export function facePlanes({
	slots,
	sample,
	width,
	height,
	strip,
	layout,
}: Canvas & {
	sample: FacePropSample | null;
	strip: Canvas;
	slots: 3 | 5;
	layout: (frame: { slot: number; axes: Basis }) => Layout;
}) {
	const subjects = panelSubjects({ sample, width, height }).slice(0, slots);
	const planes = new Array<number>(slots * 9).fill(0);
	for (const [slot, subject] of subjects.entries()) {
		if (!subject.camera) continue;
		const camera = storedFaceCamera({ matrix: subject.camera });
		const { rows } = projectFacePlane({
			camera,
			width,
			height,
			strip,
			placement: layout({ slot, axes: camera.axes }),
		});
		planes.splice(slot * 9, 9, ...rows);
	}
	return planes;
}

export function localFaceUV({ slots }: { slots: 1 | 3 | 5 }) {
	return `
uniform vec3 planes[${slots * 3}];
bool faceUV(int row,out vec2 uv){
 vec3 p=vec3(vUv*2.-1.,1.);
 float depth=dot(planes[row+2],p);
 if(depth<=0.)return false;
 vec2 local=vec2(dot(planes[row],p),dot(planes[row+1],p))/depth;
 uv=vec2(.5)+vec2(.5,-.5)*local;
 return all(lessThanEqual(abs(local),vec2(1.)));
}`;
}
