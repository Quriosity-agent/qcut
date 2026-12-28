import { panelSlotCount } from "./effect-landmarks.js";
import { makeupSubjects, panelSubjects } from "./face-capture.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { controlPoints, liquifyPoints } from "./liquify-grid.js";
import { actionStride, maxSteps, faceVertices } from "./liquify-assets.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { layerShader, type layerGraph } from "./layer-composition.js";

const f = Math.fround;
const stepValues = 7;
const rowLength = faceVertices * 2 + maxSteps * stepValues;
export const liquifySurface = { width: rowLength / 2, height: 4, stream: true };
interface Layout {
	width: number;
	height: number;
	actions: Float32Array;
}
interface Face extends Layout {
	anchors: Float32Array;
	yaw: number;
}
// The side test uses the undeformed midline. A shifted chin changes which cheek gets attenuated.
function taper({ anchors, width, height, yaw }: Omit<Face, "actions">) {
	const degrees = f(f(Math.abs(yaw) * 180) / f(Math.PI));
	if (degrees <= 20) return;
	const gain = f(1 - f(f(f(degrees - 20) / 70) ** f(0.3)));
	const axis = [43, 49, 87, 93, 16].map((index) => ({
		x: f(anchors[2 * index] * width),
		y: f(anchors[2 * index + 1] * height),
	}));
	let x = 0,
		y = 0,
		xx = 0,
		xy = 0,
		yy = 0;
	for (const point of axis) {
		x += point.x;
		y += point.y;
		xx += point.x * point.x;
		xy += point.x * point.y;
		yy += point.y * point.y;
	}
	const count = axis.length;
	x /= count;
	y /= count;
	const angle =
		Math.atan2(2 * (xy / count - x * y), (xx - yy) / count - x * x + y * y) / 2;
	const ny = -Math.cos(angle) * Math.sign(angle);
	const nx = Math.abs(Math.sin(angle));
	return ({ cx, cy }: { cx: number; cy: number }) =>
		((cx - x) * nx + (cy - y) * ny) * yaw < 0 ? gain : 1;
}
export function steps({ anchors, yaw, width, height, actions }: Face) {
	const dx = f(f(anchors[154] * width) - f(anchors[148] * width));
	const dy = f(f(anchors[155] * height) - f(anchors[149] * height));
	const scale = f(Math.min(10, 1 / f(f(Math.cos(yaw)) + f(0.001))));
	const x = f(dx * 0.25 * scale),
		y = f(dy * 0.25 * scale);
	const degrees = Math.abs(f(f((yaw * 0.5) / f(Math.PI)) * 360));
	// Extreme profiles use the perspective factor instead of the frontal radius.
	const expansion =
		degrees >= 57 ? scale : f(1 + f(f(Math.sin(Math.abs(yaw))) + f(0.001)));
	const radius = f(Math.sqrt(f(f(dx * dx) + f(dy * dy)))) * expansion;
	const profile = taper({ anchors, width, height, yaw });
	const values = new Float32Array((actions.length / actionStride) * stepValues);
	for (
		let k = 0, j = 0;
		k < actions.length;
		k += actionStride, j += stepValues
	) {
		const anchor = actions[k + 6] * 2;
		const sx = f(
			f(f(anchors[anchor] * width) + f(x * actions[k + 2])) -
				f(y * actions[k + 3])
		);
		const sy = f(
			f(f(anchors[anchor + 1] * height) + f(y * actions[k + 2])) +
				f(x * actions[k + 3])
		);
		values[j] = sx;
		values[j + 1] = sy;
		values[j + 2] = f(sx + f(x * actions[k + 4])) - f(y * actions[k + 5]);
		values[j + 3] = f(sy + f(y * actions[k + 4])) + f(x * actions[k + 5]);
		values[j + 4] = actions[k];
		values[j + 5] = radius * actions[k + 7];
		const weight =
			profile?.({
				cx: (sx + values[j + 2]) * 0.5,
				cy: (sy + values[j + 3]) * 0.5,
			}) ?? 1;
		values[j + 6] = actions[k + 8] * weight;
	}
	return values;
}
export function packLiquify({
	sample,
	width,
	height,
	actions,
	triples,
}: { sample: FacePropSample; triples: Uint16Array } & Layout) {
	const anchors = controlPoints({ sample, width, height });
	const yaw = sample.yaw ?? 0;
	const row = new Float32Array(rowLength);
	row.set(liquifyPoints({ anchors, yaw, triples }));
	row.set(steps({ anchors, yaw, width, height, actions }), faceVertices * 2);
	return row;
}

const vertex = `#version 410 core
${surfaceCoordinates}
uniform vec4 qClock;
out vec2 vUv;
float value(int i){return unpackCoord(ivec2(i%${liquifySurface.width},int(qClock.y)*2+i/${liquifySurface.width}));}
vec2 pair(int i){return vec2(value(i),value(i+1));}
vec2 applyAction(vec2 p,int i){
 vec2 origin=pair(i);
 vec2 target=pair(i+2);
 float mode=value(i+4);
 float radius=value(i+5);
 float gain=value(i+6);
 if(radius<=0.)return p;
 if(mode==0.){
  float weight=clamp(1.-distance(p,origin)/radius,0.,1.);
  return p-((target-origin)*weight)*gain;
 }
 float t=distance(p,target)/radius;
 float factor=clamp(1.-gain*(1.-t*t),0.,1.);
 return target+(p-target)*(mode==1.?factor:1./max(.0001,factor));
}
void main(){
 if(gl_VertexID<4){
  vUv=vec2(gl_VertexID&1,gl_VertexID>>1);
  gl_Position=vec4(vUv*2.-1.,0.,1.);
  return;
 }
 if(qClock.x==0.){gl_Position=vec4(2.,2.,0.,1.);vUv=vec2(0.);return;}
 vec2 st=pair((gl_VertexID-4)*2);
 vec2 size=qClock.zw;
 vec2 p=st*size;
 for(int k=0;k<int(qClock.x);k++)p=applyAction(p,${faceVertices * 2}+k*${stepValues});
 gl_Position=vec4(st*2.-1.,0.,1.);
 vUv=p/size;
}`;

function subjectsForWarp({
	sample,
	width,
	height,
	slots,
}: {
	sample: FacePropSample | null;
	width: number;
	height: number;
	slots: 1 | 2 | 3 | typeof panelSlotCount;
}) {
	if (slots === panelSlotCount) return makeupSubjects({ sample });
	if (slots === 3)
		return panelSubjects({ sample, width, height }).slice(0, slots);
	return slots === 1 ? [sample] : [sample, sample?.secondary];
}

export function liquifyPass({
	graph,
	width,
	height,
	actions,
	indices,
	triples,
	source = 0,
	surface = -1,
	slots = 2,
}: Layout & {
	source?: number;
	surface?: number;
	slots?: 1 | 2 | 3 | typeof panelSlotCount;
	graph: ReturnType<typeof layerGraph>;
	indices: Uint16Array;
	triples: Uint16Array;
}) {
	const ordered = new Uint16Array(indices.length + 6);
	ordered.set([0, 1, 2, 2, 1, 3]);
	for (const [i, index] of indices.entries()) ordered[i + 6] = index + 4;
	const geometry = {
		points: Buffer.alloc((4 + faceVertices) * 16),
		indices: Buffer.from(ordered.buffer),
	};
	let present = 0;
	let original = source;
	for (let slot = 0; slot < slots; slot++) {
		original = graph.stage({
			vertex,
			geometry,
			source: layerShader({
				body: "uniform sampler2D original; void main(){pixel=texture(original,vUv);}",
			}),
			uniforms: {},
			inputs: { original, surface },
			clock: () => [
				slot < present ? actions.length / actionStride : 0,
				slot,
				width,
				height,
			],
		});
	}
	function encode({ sample }: { sample: FacePropSample | null }) {
		const both = new Float32Array(rowLength * slots);
		present = 0;
		const subjects = subjectsForWarp({ sample, width, height, slots });
		for (const face of subjects) {
			if (!face) break;
			both.set(
				packLiquify({ sample: face, width, height, actions, triples }),
				rowLength * present
			);
			present++;
		}
		return Buffer.from(both.buffer);
	}
	return { encode, output: original };
}
