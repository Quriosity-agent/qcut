import { createContourReader } from "./matte-contours.js";
import { softenContour } from "./matte-pencil.js";
import { surfaceCoordinates } from "./surface-coordinates.js";

const limit = 4096;
const pitch = 1024;
const rows = Math.ceil(((limit + 1) * 4) / pitch);
interface Polygon {
	path: Float32Array;
	width: number;
	height: number;
}

export function doorOutline({ mask }: { mask: Uint8Array }) {
	if (mask.length !== 512 * 512 * 4) throw new RangeError("Invalid door mask.");
	const bytes = new Uint8Array(128 * 128);
	for (let i = 0; i < bytes.length; i++) {
		const offset =
			((4 * Math.floor(i / 128) + 1) * 512 + 4 * (i % 128) + 1) * 4;
		const sample =
			mask[offset] +
			mask[offset + 4] +
			mask[offset + 2048] +
			mask[offset + 2052];
		bytes[i] = Number(sample >= 502);
	}
	const contour = createContourReader({ width: 128, height: 128 })({
		bytes,
	})[0];
	if (!contour) throw new Error("Empty door silhouette.");
	const path = softenContour({ points: contour.points, offset: 0 });
	if (!path.length) throw new Error("Invalid door silhouette.");
	return { path, width: 128, height: 128 };
}

function writeContour({
	slots,
	shape: { path, width, height },
	right,
}: {
	slots: Float32Array;
	shape: Polygon;
	right: boolean;
}) {
	const points = path.length / 2;
	const count = Math.min(points, limit);
	if (count < 4) throw new Error("Incomplete door polygon.");
	let cx = 0,
		cy = 0,
		pivot = right ? -1 : 1;
	for (let i = 0; i < count; i++) {
		const p = Math.floor((i * points) / count) * 2;
		const u = path[p] / (width - 1),
			v = 1 - path[p + 1] / (height - 1);
		const x = u * 2 - 1;
		pivot = right ? Math.max(pivot, x) : Math.min(pivot, x);
		const offset = (i + 1) * 4;
		slots[offset] = u;
		slots[offset + 1] = v;
		cx += u;
		cy += v;
	}
	slots[0] = cx / count;
	slots[1] = cy / count;
	for (let i = 1; i <= count; i++) {
		const j = i === count ? 1 : i + 1;
		const x = slots[4 * j] - slots[4 * i];
		const y = slots[4 * j + 1] - slots[4 * i + 1];
		const d = Math.hypot(x, y) || 1;
		// Side strips share their edge normals with both surface fans.

		slots[i * 4 + 2] = y / d;
		slots[i * 4 + 3] = -x / d;
	}
	slots[6] = slots[count * 4 + 2];
	slots[7] = slots[count * 4 + 3];
	return { count, pivot };
}

function geometry() {
	const span = limit + 2;
	const indices = new Uint16Array(limit * 12);
	const points = new Float32Array(4 * span * 4);
	for (let layer = 0; layer < 4; layer++) {
		for (let j = 0; j < span; j++) {
			const offset = (layer * span + j) * 4;
			points[offset] = j;
			points[offset + 1] = layer % 2 === 0 ? 1 : -1;
			points[offset + 2] = layer === 0 ? 0 : layer === 1 ? 1 : 2;
		}
	}
	for (let i = 0; i < limit; i++) {
		const p = i + 1;
		const a = 2 * span + p,
			b = 3 * span + p;
		indices.set(
			[0, p, p + 1, span, span + p + 1, span + p, a, b, a + 1, a + 1, b, b + 1],
			i * 12
		);
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
	};
}

export function doorStream({
	maskWidth,
	maskHeight,
	mask,
}: {
	maskWidth: number;
	maskHeight: number;
	mask: Uint8Array;
}) {
	const texture = { width: pitch, height: rows * 2, stream: true };
	const bytes = Buffer.alloc(texture.width * texture.height * 4);
	const fallback = doorOutline({ mask });
	const trace = createContourReader({
		width: maskWidth,
		height: maskHeight,
		portraitBorder: 0,
	});
	function panel({ right }: { right: boolean }) {
		const row = right ? rows : 0;
		const slots = new Float32Array(
			bytes.buffer,
			bytes.byteOffset + row * pitch * 4,
			pitch * rows
		);
		let current = writeContour({ slots, shape: fallback, right });
		let hinge = current.pivot;

		function clock({ angle }: { angle: number }) {
			return [
				Math.cos(angle),
				Math.sin(angle),
				current.pivot,
				current.count,
				row,
				hinge,
			];
		}
		return {
			update({ shape }: { shape: Polygon }) {
				hinge = current.pivot;
				current = writeContour({ slots, shape, right });
			},
			settle() {
				hinge = current.pivot;
			},
			clock,
			reset() {
				current = writeContour({ slots, shape: fallback, right });
				hinge = right ? current.pivot : -1;
			},
		};
	}
	const left = panel({ right: false }),
		right = panel({ right: true });
	let previous = -1;
	let faces = false;
	return {
		data: { texture, bytes },
		geometry: geometry(),
		left,
		right,
		update({
			matte,
			time,
			seconds,
			multiple,
		}: {
			matte: Uint8Array;
			time: number;
			seconds: number;
			multiple: boolean;
		}) {
			if (previous === seconds) return;
			const first = previous < 0 || previous > seconds;
			previous = seconds;
			const useMask = !(first ? multiple : faces);
			faces = multiple;
			if (first) {
				left.reset();
				right.reset();
			}
			if (time >= 0.7733335) {
				left.settle();
				right.settle();
				return;
			}
			const contour = useMask ? trace({ bytes: matte })[0] : undefined;
			const path = contour
				? softenContour({ points: contour.points, offset: 0 })
				: undefined;
			const shape = path?.length
				? { path, width: maskWidth, height: maskHeight }
				: fallback;
			// The hinge uses the preceding mesh bounds. Each panel freezes its silhouette independently.
			if (!first) {
				if (time < 0.085) left.update({ shape });
				else left.settle();
			}
			right.update({ shape });
		},
	};
}
export const doorVertex = `#version 410 core
layout(location=0) in vec2 corner;
layout(location=1) in vec2 panel;
uniform vec4 qClock,qExtra;
uniform float aspect, thickness;
out vec2 vUv;
out vec3 v_nDirWS,v_posWS,v_tDirWS,v_bDirWS;
flat out int side;
${surfaceCoordinates}
float pointValue(int address){
 return unpackCoord(ivec2(address%${pitch},address/${pitch}+int(qExtra.x)));
}
void main(){
 int point=corner.x>qClock.w?1:int(corner.x);
 int base=point*4;
 vUv=vec2(pointValue(base),pointValue(base+1));
 side=int(panel.x);
 vec3 p=vec3((2.*vUv.x-1.-qClock.z)*.66*aspect,(2.*vUv.y-1.)*.66,.075*corner.y*thickness);
 float c=qClock.x,s=qClock.y;
 vec3 rotated=vec3(c*p.x-s*p.z+.66*aspect*qExtra.y,p.y,s*p.x+c*p.z);
 float w=2.04-rotated.z;
 gl_Position=vec4(3.07768354*vec2(rotated.x/aspect,rotated.y),1.00020002*w-.0020002,w);
 vec2 n=vec2(pointValue(base+2),pointValue(base+3));
 v_nDirWS=point==0?vec3(s*corner.y,0.,-c*corner.y):normalize(vec3(c*n.x,n.y*aspect,s*n.x));
 v_posWS=side==1?rotated-vec3(0.,0.,2.04):vec3(2.*vUv.x-1.-qClock.z,2.*vUv.y-1.,corner.y*thickness*.5);
 v_tDirWS=vec3(1.,0.,0.);
 v_bDirWS=vec3(0.,1.,0.);
}`;
