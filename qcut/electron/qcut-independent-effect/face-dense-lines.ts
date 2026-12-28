import { surfaceCoordinates } from "./surface-coordinates.js";

// The scan mesh stores a line list. Expand each edge to a one-pixel screen-space strip.
export function lineGeometry({ edges }: { edges: Uint16Array }) {
	if (!edges.length || edges.length % 2 || edges.length > 32768)
		throw new RangeError("Invalid dense face line list.");
	const points = Buffer.alloc(edges.length * 32);
	const indices = Buffer.alloc(edges.length * 6);
	const corners = [0, 1, 2, 2, 1, 3];
	for (let i = 0; i < edges.length; i += 2) {
		for (let j = 0; j < 4; j++) {
			const offset = (i * 2 + j) * 16;
			points.writeFloatLE(edges[i], offset);
			points.writeFloatLE(edges[i + 1], offset + 4);
		}
		for (const [j, k] of corners.entries())
			indices.writeUInt16LE(i * 2 + k, i * 6 + j * 2);
	}
	return { points, indices };
}

export const lineVertex = `#version 410 core
layout(location=0) in vec2 edge;
${surfaceCoordinates}
uniform vec2 canvas;
vec4 projectPoint(int index){
 return vec4(unpackCoord(ivec2(0,index)),unpackCoord(ivec2(1,index)),unpackCoord(ivec2(2,index)),unpackCoord(ivec2(3,index)));
}
void main(){
 vec4 start=projectPoint(int(edge.x)),end=projectPoint(int(edge.y));
 if(min(start.w,end.w)<=0.){gl_Position=vec4(0.,0.,0.,1.);return;}
 vec2 delta=(end.xy/end.w-start.xy/start.w)*canvas;
 vec2 normal=vec2(-delta.y,delta.x)/max(length(delta),.000001);
 vec4 point=(gl_VertexID&2)==0?start:end;
 point.xy+=normal*((gl_VertexID&1)==0?-1.:1.)*point.w/canvas;
 gl_Position=point;
}`;
