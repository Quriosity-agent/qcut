import type { FacePropSample } from "./face-prop-transform.js";
import { layerShader, type layerGraph } from "./layer-composition.js";
import { landmarkSize } from "./landmark-frame.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { stretchControls, type StretchRig } from "./stretch-controls.js";

const columns = 36;
const rows = 64;
function geometry() {
	const cells = new Uint16Array((rows - 1) * (columns - 1) * 6);
	let offset = 0;
	for (let j = 0; j < rows - 1; j++) {
		for (let i = 0; i < columns - 1; i++) {
			const a = j * columns + i;
			cells.set(
				[a, a + 1, a + columns, a + 1, a + columns, a + columns + 1],
				offset
			);
			offset += 6;
		}
	}
	return {
		points: Buffer.alloc(columns * rows * 16),
		indices: Buffer.from(cells.buffer),
	};
}

const vertex = `#version 410 core
${surfaceCoordinates}
uniform vec4 qClock;
uniform float softening;
out vec2 vUv;
vec4 control(int index){
 ivec2 at=ivec2(index*4,int(qClock.y));
 return vec4(unpackCoord(at),unpackCoord(at+ivec2(1,0)),unpackCoord(at+ivec2(2,0)),unpackCoord(at+ivec2(3,0)));
}
float weight(vec2 d){return 1./(dot(d,d)*.25+softening+.00001);}
void main(){
 int id=gl_VertexID;
 vec2 st=vec2(id%${columns},id/${columns})/vec2(${columns - 1}.,${rows - 1}.);
 gl_Position=vec4(st*2.-1.,0.,1.);
 int count=int(qClock.x);
 if(count==0){vUv=st;return;}
 vec2 p=st*qClock.zw;
 vec4 center=vec4(0.);
 float total=0.;
 for(int i=0;i<count;i++){
  vec4 point=control(i);
  float w=weight(point.zw-p);
  total+=w;
  center+=w*point;
 }
 center/=total;
 vec2 d=p-center.zw;
 float moment=0.;
 vec2 mapped=vec2(0.);
 for(int i=0;i<count;i++){
  vec4 point=control(i);
  vec4 rel=point-center;
  float w=weight(point.zw-p);
  float cosine=dot(rel.xy,rel.zw);
  float sine=rel.x*rel.w-rel.y*rel.z;
  vec2 u=w*d;
  mapped+=u*cosine+vec2(u.y,-u.x)*sine;
  moment+=w*dot(rel.zw,rel.zw);
 }
 vUv=clamp((mapped/max(moment,1e-8)+center.xy)/qClock.zw,0.,1.);
}`;
interface Dimensions {
	width: number;
	height: number;
}
export function stretchOrder({
	sample,
	width,
	height,
}: { sample: FacePropSample | null } & Dimensions) {
	if (!sample) return [];
	const peers = sample.peers ?? (sample.secondary ? [sample.secondary] : []);
	if (!peers.length) return [sample];
	const size = landmarkSize({ width, height, lumi: true, multiFace: true });
	function area({ points }: FacePropSample) {
		let l = Infinity,
			r = -Infinity,
			t = Infinity,
			b = -Infinity;
		for (const { x, y } of points) {
			l = Math.min(l, x);
			r = Math.max(r, x);
			t = Math.min(t, y);
			b = Math.max(b, y);
		}
		// Lua multiplies two separately normalized float32 extents in double precision.
		const w = Math.fround(
			Math.trunc(((r - l) * size.width) / width) / size.width
		);
		const h = Math.fround(
			Math.trunc(((b - t) * size.height) / height) / size.height
		);
		return w * h;
	}
	return [sample, ...peers].sort((a, b) => area(b) - area(a));
}

export function stretchPass({
	graph,
	rig,
	width,
	height,
	source,
}: Dimensions & {
	graph: ReturnType<typeof layerGraph>;
	rig: StretchRig;
	source: number;
}) {
	const { project, count } = stretchControls({ rig, width, height });
	const mesh = geometry();
	let active = 0;
	let original = source;
	for (const slot of [0, 1]) {
		original = graph.stage({
			vertex,
			geometry: mesh,
			inputs: { surface: -2, original },
			source: layerShader({
				body: "uniform sampler2D original; void main(){pixel=texture(original,vUv);}",
			}),
			uniforms: { softening: 500 * (height / rig.designHeight) ** 2 },
			clock: () => [slot < active ? count : 0, slot, width, height],
		});
	}
	return {
		texture: { stream: true, width: count * 4, height: 2 },
		encode({ sample }: { sample: FacePropSample | null }) {
			const subjects = stretchOrder({ sample, width, height });
			active = subjects.length;
			const data = new Float32Array(count * 8);
			for (const [index, subject] of subjects.entries())
				data.set(project({ sample: subject }), index * count * 4);
			return Buffer.from(data.buffer);
		},
	};
}
