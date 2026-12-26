import {
	meshObjects,
	meshSurface,
	meshRecords,
	meshVector,
	meshFloats,
} from "./skinned-mesh.js";

const channels = [
	"eyeLookDown_L",
	"noseSneer_L",
	"eyeLookIn_L",
	"browInnerUp",
	"eyeSquint_L",
	"mouthClose",
	"mouthLowerDown_R",
	"jawOpen",
	"mouthShrugLower",
	"mouthLowerDown_L",
	"mouthFunnel",
	"eyeLookIn_R",
	"eyeLookDown_R",
	"noseSneer_R",
	"mouthRollUpper",
	"jawRight",
	"mouthDimple_L",
	"mouthRollLower",
	"mouthSmile_L",
	"mouthPress_L",
	"mouthSmile_R",
	"mouthPress_R",
	"mouthDimple_R",
	"mouthLeft",
	"browDown_R",
	"browDown_L",
	"mouthFrown_L",
	"eyeBlink_L",
	"cheekSquint_L",
	"browOuterUp_L",
	"eyeLookUp_L",
	"jawLeft",
	"mouthStretch_L",
	"mouthStretch_R",
	"mouthPucker",
	"eyeLookUp_R",
	"browOuterUp_R",
	"cheekSquint_R",
	"eyeBlink_R",
	"mouthUpperUp_L",
	"mouthFrown_R",
	"eyeSquint_R",
	"jawForward",
	"mouthUpperUp_R",
	"cheekPuff",
	"eyeLookOut_L",
	"eyeLookOut_R",
	"eyeWide_R",
	"mouthRight",
	"eyeWide_L",
	"mouthShrugUpper",
	"tongueOut",
];

function check(ok: boolean): asserts ok {
	if (!ok) throw new RangeError("Invalid 3D avatar geometry.");
}

export function expressionDefaults({ scene }: { scene: Buffer }) {
	const active = new Set<number>();
	const values = new Float32Array(channels.length);
	for (const [index, name] of channels.entries()) {
		const key = Buffer.from("\0\0" + name);
		key.writeUInt16LE(name.length);
		const at = scene.indexOf(key);
		if (at < 0) continue;
		const offset = at + key.length;
		const type = scene.readUInt32LE(offset + 4);
		if (type !== 5 && type !== 3) continue;
		const weight =
			type === 5
				? scene.readDoubleLE(offset + 8)
				: scene.readInt32LE(offset + 8);
		check(Number.isFinite(weight) && Math.abs(weight) <= 8);
		active.add(index);
		values[index] = weight;
	}
	return { active, values };
}

interface Morph {
	key: number;
	ids: Uint16Array;
	deltas: Float32Array;
}
function targets({
	item,
	active,
	n,
}: {
	item: ReturnType<typeof meshObjects>[number];
	active: Set<number>;
	n: number;
}) {
	const shapes = meshRecords({
		bytes: item.fields()(0x091a4591, 34),
		type: 0x5bbf8a9b,
		limit: 128,
	});
	const seen = new Set<number>();
	const targets: Morph[] = [];
	for (const field of shapes) {
		const name = meshVector({ bytes: field(0x7c9b0c46, 0), width: 1 }).toString(
			"utf8"
		);
		const key = channels.indexOf(name);
		if (!active.has(key) || seen.has(key)) continue;
		seen.add(key);
		const steps = meshRecords({
			bytes: field(0xcfb0ab5f, 34),
			type: 0x4901bb09,
			limit: 3,
		});
		check(steps.length === 1 || (name === "tongueOut" && steps.length === 3));
		for (const [step, shape] of steps.entries()) {
			const endpoint = shape(0x510fadc0, 5).readDoubleLE();
			check(Math.abs(endpoint - (step + 1) / steps.length) < 1e-6);
			const indices = meshVector({ bytes: shape(0x9e46d684, 22), width: 2 });
			const data = meshVector({ bytes: shape(0x0a809326, 24), width: 4 });
			check(indices.length <= 2 * n && data.length === indices.length * 12);
			const ids = new Uint16Array(indices.length / 2);
			for (let j = 0; j < ids.length; j++) {
				ids[j] = indices.readUInt16LE(2 * j);
				check(ids[j] < n);
			}
			targets.push({
				key: steps.length === 1 ? key : key + 64 * (step + 1),
				ids,
				deltas: meshFloats(data),
			});
		}
	}
	return targets;
}

export function avatarPart({
	file,
	companion,
	active,
}: {
	file: Buffer;
	companion?: Buffer;
	active: Set<number>;
}) {
	const [geometry, ...others] = meshObjects({ bytes: file, limit: 64 });
	check(geometry.type === 0x7c890592);
	if (companion) others.push(...meshObjects({ bytes: companion }));
	const surface = meshSurface({ field: geometry.fields() });
	const morphers = others.filter((x) => x.type === 0x363e9d02);
	check(morphers.length <= 1 && (!companion || morphers.length === 1));
	const morphs = morphers.length
		? targets({ item: morphers[0], active, n: surface.n })
		: [];
	return { surface, morphs };
}

type Part = ReturnType<typeof avatarPart>;
const stride = 11;
const atlasWidth = 1024;

export function avatarMesh({
	parts,
	rigid = false,
}: {
	parts: readonly Part[];
	rigid?: boolean;
}) {
	const vertices = parts.reduce((n, p) => n + p.surface.n, 0);
	const count = parts.reduce((n, p) => n + p.surface.indices.length, 0);
	const entries = parts.reduce(
		(n, p) => n + p.morphs.reduce((m, x) => m + x.ids.length, 0),
		0
	);
	check(
		parts.length > 0 &&
			parts.length <= (rigid ? 48 : 3) &&
			vertices <= 65536 &&
			count <= 1048576
	);
	const height = Math.ceil((vertices * stride + entries * 4) / atlasWidth);
	check(height > 0 && height <= 4096);
	const pixels = Buffer.alloc(atlasWidth * height * 4);
	const data = new Float32Array(
		pixels.buffer,
		pixels.byteOffset,
		pixels.byteLength / 4
	);
	const points = Buffer.alloc(vertices * 16);
	const indices = Buffer.alloc(count * 2);
	const offsets = new Uint32Array(vertices);
	let first = 0,
		index = 0,
		cursor = vertices * stride;
	for (const [part, { surface, morphs }] of parts.entries()) {
		const { attr, n, normals, uv, positions } = surface;
		check(rigid ? !attr.skin && !morphs.length : attr.tangent !== undefined);
		for (const { ids } of morphs) for (const id of ids) offsets[first + id]++;
		for (let i = 0; i < n; i++) {
			const id = first + i;
			const dst = id * stride;
			const tangent = i * attr.stride + (attr.tangent ?? 0);
			for (let k = 0; k < 3; k++) {
				points.writeFloatLE(positions[3 * i + k], 16 * id + 4 * k);
				data[dst + k] = normals[3 * i + k];
			}
			points.writeFloatLE(part, id * 16 + 12);
			if (attr.tangent !== undefined) {
				for (let k = 0; k < 4; k++)
					data[dst + k + 3] = surface.vertices[tangent + k];
			}
			data[dst + 7] = uv[2 * i];
			data[dst + 8] = uv[2 * i + 1];
			data[dst + 9] = cursor;
			data[dst + 10] = offsets[id];
			const length = offsets[id];
			check(length <= 54);
			offsets[id] = cursor;
			cursor += 4 * length;
		}
		// Normals remain in the rest pose even when a target supplies normal deltas.
		for (const { key, ids, deltas } of morphs) {
			for (let i = 0; i < ids.length; i++) {
				const id = first + ids[i];
				const k = offsets[id];
				data[k] = key;
				data[k + 1] = deltas[6 * i];
				data[k + 2] = deltas[6 * i + 1];
				data[k + 3] = deltas[6 * i + 2];
				offsets[id] += 4;
			}
		}
		for (const id of surface.indices)
			indices.writeUInt16LE(first + id, index++ * 2);
		first += n;
	}
	check(cursor === vertices * stride + entries * 4);
	return {
		geometry: { points, indices },
		pixels,
		texture: { width: atlasWidth, height },
	};
}

export const avatarAttributes = `
layout(location=0) in vec2 positionXY;
layout(location=1) in vec2 positionZPart;
uniform sampler2D attributesImage;
uniform vec4 expressions[13];
float attributeValue(int i){
 vec4 c=texelFetch(attributesImage,ivec2(i & ${atlasWidth - 1},i / ${atlasWidth}),0);
 uvec4 bytes=uvec4(floor(c*255.+.5));
 return uintBitsToFloat(bytes.x|(bytes.y<<8)|(bytes.z<<16)|(bytes.w<<24));
}
vec3 triple(int i){
 return vec3(attributeValue(i),attributeValue(i+1),attributeValue(i+2));
}
vec3 deform(int i) {
 vec3 p=vec3(positionXY,positionZPart.x);
 int first=int(attributeValue(i+9)), count=int(attributeValue(i+10));
 for(int j=0;j<count;j++){
  int entry=first+4*j, packedKey=int(attributeValue(entry));
  int channel=packedKey&63, stepIndex=packedKey>>6;
  float amount=expressions[channel>>2][channel&3];
  if(abs(amount)<=.001)continue;
  if(stepIndex>0)amount=max(0.,1.-abs(3.*clamp(amount,0.,1.)-float(stepIndex)));
  p+=amount*triple(entry+1);
 }
 return p;
}
`;
export const vertexStride = stride;
