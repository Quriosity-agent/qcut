import { avatarAttributes } from "./avatar-mesh.js";
import {
	meshSurface,
	meshObjects,
	decodeSkinnedMesh,
	multiplySkinTransforms,
} from "./skinned-mesh.js";
import { cameraTransforms, rigTransforms } from "./scene-rig.js";
import type { AnimatedHierarchy } from "./rig-binding.js";

export interface DrawPart {
	start?: number;
	node: number;
	color: number;
	bytes: Buffer;
}
interface Joint {
	id: number;
	inverse?: Float32Array;
}

function check(v: boolean): asserts v {
	if (!v) throw new RangeError("Invalid accessory batch.");
}
function surface({ bytes }: { bytes: Buffer }) {
	const [mesh] = meshObjects({ bytes });
	check(mesh.type === 0x7c890592);
	const plane = meshSurface({ field: mesh.fields(), allowUntextured: true });
	const skin = plane.attr.skin ? decodeSkinnedMesh({ bytes }) : null;
	return { plane, skin };
}

export function rigBatch({
	parts,
	hierarchy,
	anchor,
	rigidTangents = false,
}: {
	parts: DrawPart[];
	hierarchy: AnimatedHierarchy;
	anchor: number;
	rigidTangents?: boolean;
}) {
	const sources = new Map<Buffer, ReturnType<typeof surface>>();
	let count = 0,
		vertices = 0;
	for (const { bytes } of parts) {
		const data = sources.get(bytes) ?? surface({ bytes });
		sources.set(bytes, data);
		vertices += data.plane.n;
		count += data.plane.indices.length;
	}
	check(vertices > 0 && vertices <= 262144 && count <= 1048576);
	const wide = vertices > 65536;
	const points = Buffer.alloc(vertices * 16),
		indices = Buffer.alloc(count * (wide ? 4 : 2));
	const texture = { width: 1024, height: Math.ceil(vertices / 64) };
	const pixels = Buffer.alloc(texture.width * texture.height * 4);
	const values = new Float32Array(
		pixels.buffer,
		pixels.byteOffset,
		pixels.byteLength / 4
	);
	const pending = new Map<number, number>();
	const palette: Joint[] = [];
	let first = 0,
		cursor = 0;
	for (const { node, color, bytes, start } of parts) {
		const model = sources.get(bytes);
		check(!!model);
		const { plane, skin } = model;
		const row = palette.length;
		if (start) pending.set(row, start);
		palette.push({ id: node });
		if (skin) {
			for (const { name, inverseBind } of skin.bones) {
				const id = hierarchy.bone({ id: node, name });
				palette.push({ id, inverse: inverseBind });
			}
		}
		for (let j = 0; j < plane.n; j++) {
			const at = (first + j) * 16;
			for (let k = 0; k < 3; k++)
				points.writeFloatLE(plane.positions[j * 3 + k], at + 4 * k);
			points.writeFloatLE(color, at + 12);
			values.set(plane.normals.subarray(j * 3, j * 3 + 3), at);
			values[at + 3] = row;
			values[at + 4] = plane.uv[j * 2];
			values[at + 5] = plane.uv[j * 2 + 1];
			if (rigidTangents && color >= 0) {
				const { stride, tangent, binormal } = plane.attr;
				check(!skin && tangent !== undefined && binormal !== undefined);
				// Rigid props can use the joint slots for their authored tangent frame.
				const start = j * stride;
				values.set(
					plane.vertices.subarray(start + tangent, start + tangent + 3),
					at + 8
				);
				values.set(
					plane.vertices.subarray(start + binormal, start + binormal + 3),
					at + 11
				);
			}
			if (!skin) continue;
			values[at + 6] = 1;
			values.set(skin.joints.subarray(j * 4, j * 4 + 4), at + 8);
			values.set(skin.weights.subarray(j * 4, j * 4 + 4), at + 12);
		}
		for (const id of plane.indices) {
			if (wide) indices.writeUInt32LE(first + id, 4 * cursor);
			else indices.writeUInt16LE(first + id, 2 * cursor);
			cursor++;
		}
		first += plane.n;
	}
	const ids = palette.map((p) => p.id);
	const rows = ids.length * 3;
	check(rows > 0 && rows <= 512);
	const hidden = new Float32Array(rows * 4);
	let state = hidden;
	function update({
		camera,
		time = 0,
	}: {
		camera?: readonly number[];
		time?: number;
	}) {
		if (!camera) {
			state = hidden;
			return;
		}
		const matrices = rigTransforms({ nodes: hierarchy.nodes, anchor, ids });
		for (const [j, part] of palette.entries()) {
			if (part.inverse)
				matrices[j] = multiplySkinTransforms({
					left: matrices[j],
					right: part.inverse,
				});
		}
		state = cameraTransforms({ camera, local: matrices });
		for (const [row, start] of pending)
			if (time < start) state[row * 12 + 11] = 0;
	}
	return {
		geometry: { points, indices, indexBytes: wide ? (4 as const) : undefined },
		texture,
		pixels,
		rows,
		update,
		sample: () => state,
	};
}

export function tangentVertex({ vertex }: { vertex: string }) {
	return vertex
		.replace(
			"out vec3 varWorldPosition",
			"out vec3 varWorldTangent,varWorldBinormal;\nout vec3 varWorldPosition"
		)
		.replace(
			"varTexcoord0=vec2",
			`varWorldTangent=normalize(mat3(model)*triple(i+8));
 varWorldBinormal=normalize(mat3(model)*triple(i+11));
 varTexcoord0=vec2`
		);
}
export function animatedVertex({ rows }: { rows: number }) {
	return `#version 410 core
${avatarAttributes}
uniform vec4 transforms[${rows}];
uniform vec2 lens;
out vec2 varTexcoord0,varScreenCoord;
out vec3 varWorldPosition,varWorldNormal,varModelPos;
flat out int part;
flat out float orientation;
mat4 affine(int j){
 int i=j*3;
 return transpose(mat4(transforms[i],transforms[i+1],transforms[i+2],vec4(0.,0.,0.,1.)));
}
void main(){
 int i=gl_VertexID*16;
 int row=int(attributeValue(i+3));
 mat4 model=affine(row);
 if(model[3].z>=0.){gl_Position=vec4(2.,0.,0.,1.);return;}
 part=int(positionZPart.y);
 vec4 p=vec4(positionXY,positionZPart.x,1.);
 mat4 surface=model;
 bool skin=attributeValue(i+6)>.5;
 if(skin){
 surface=mat4(0.);
 for(int j=0;j<4;j++)surface+=affine(row+1+int(attributeValue(i+8+j)))*attributeValue(i+12+j);
 }
 orientation=skin?determinant(mat3(surface)):1.;
 vec3 world=(surface*p).xyz;
 float w=-world.z;
 gl_Position=vec4(world.xy*lens,1.00001991*w-.20000199,w);
 varScreenCoord=gl_Position.xy/w;
 varWorldPosition=world+vec3(0.,0.,40.);
 varModelPos=p.xyz;
 mat3 inv=inverse(mat3(model));
 vec3 n=triple(i);
 if(skin)n=inv*(mat3(surface)*n);
 varWorldNormal=normalize(transpose(inv)*n);
 varTexcoord0=vec2(attributeValue(i+4),attributeValue(i+5));
}`;
}
