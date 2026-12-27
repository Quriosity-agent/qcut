import { panelSubjects } from "./face-capture.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { panelVertexCount } from "./panel-packet.js";

const triangleTag = Buffer.from("5f2c286b160000000b070000", "hex");
const slots = 3;
export const contourTexture = {
	width: panelVertexCount * 4,
	height: slots,
	stream: true,
};

export function contourIndices({ bytes }: { bytes: Buffer }) {
	const start = bytes.indexOf(triangleTag);
	const offset = start + triangleTag.length;
	const count = 1803;
	if (
		start < 0 ||
		bytes.indexOf(triangleTag, offset) >= 0 ||
		offset + count * 2 > bytes.length
	)
		throw new Error("Incomplete panel contour topology.");
	const order = new Uint16Array(count);
	// The first two triangles in the scene address its own four canvas corners.
	order.set([0, 1, 2, 2, 1, 3]);
	for (let index = 6; index < count; index++) {
		const vertex = bytes.readUInt16LE(offset + index * 2);
		if (vertex >= panelVertexCount)
			throw new Error("Invalid panel contour index.");
		order[index] = 4 + vertex;
	}
	return Buffer.from(order.buffer);
}

const vertex = `#version 410 core
${surfaceCoordinates}
uniform vec4 qClock;
out vec2 vUv;
void main(){
 if(gl_VertexID<4){
   vUv=vec2(gl_VertexID&1,gl_VertexID>>1);
   gl_Position=vec4(vUv*2.-1.,0.,1.);
   return;
 }
 if(qClock.x==0.){gl_Position=vec4(2.,2.,0.,1.);vUv=vec2(0.);return;}
 ivec2 p=ivec2((gl_VertexID-4)*4,int(qClock.y));
 gl_Position=vec4(unpackCoord(p),unpackCoord(p+ivec2(1,0)),0.,1.);
 vUv=vec2(unpackCoord(p+ivec2(2,0)),unpackCoord(p+ivec2(3,0)));
}`;

export function contourPass({
	graph,
	width,
	height,
	indices,
	surface,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	indices: Buffer;
	surface: number;
}) {
	const geometry = {
		points: Buffer.alloc((4 + panelVertexCount) * 16),
		indices,
	};
	let active = 0;
	let output = 0;
	for (let slot = 0; slot < slots; slot++) {
		output = graph.stage({
			vertex,
			geometry,
			source: layerShader({
				body: "uniform sampler2D original; void main(){pixel=texture(original,vUv);}",
			}),
			uniforms: {},
			inputs: { original: output, surface },
			clock: () => [Number(slot < active), slot],
		});
	}
	function encode({ sample }: { sample: FacePropSample | null }) {
		const data = Buffer.alloc(panelVertexCount * 16 * slots);
		const people = panelSubjects({ sample, width, height }).slice(0, slots);
		active = people.length;
		for (const [slot, person] of people.entries()) {
			if (person.contour?.length !== panelVertexCount * 16)
				throw new Error("Invalid panel contour.");
			person.contour.copy(data, slot * panelVertexCount * 16);
		}
		return data;
	}
	return { output, encode };
}
