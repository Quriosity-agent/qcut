import { materialGlsl } from "./seek-graph.js";

const quad = `
#define qUv vec2(1-(gl_VertexID&1),gl_VertexID>>1)
#define qPos (qUv*2.-1.)
`;
const indexed = `
layout(location=0) in vec2 qPos;
layout(location=1) in vec2 qUv;
`;

function attribute({ name, count }: { name: string; count: string }) {
	const id = name.replaceAll("_", "").toLowerCase();
	const xy = id === "aposition" || id === "position" || id === "attposition";
	if (!xy && !["atexcoord0", "texcoord0", "attuv", "atttexcoord0"].includes(id))
		throw new Error("Unsupported effect surface attribute.");
	const value = xy ? "qPos" : "qUv";
	if (count === "2") return value;
	return count === "3" ? `vec3(${value},0.)` : `vec4(${value},0.,1.)`;
}

export function pairedShaders({
	fragment,
	vertex,
	replace,
	mesh = false,
}: {
	fragment: Buffer;
	vertex: Buffer;
	replace?: Record<string, string>;
	mesh?: boolean;
}) {
	const inputs = materialGlsl({ bytes: vertex, replace })
		.replace(/\bvarying\b/g, "out")
		.replace(
			/\battribute\s+vec([234])\s+(\w+)\s*;/g,
			(_full, count: string, name: string) =>
				`\n#define ${name} ${attribute({ name, count })}\n`
		);
	const outputs = materialGlsl({ bytes: fragment, replace }).replace(
		/\bvarying\b/g,
		"in"
	);
	const common = `#version 410 core
uniform vec4 qClock,qExtra,qDetail,qControl;
#define texture2D texture
`;
	return {
		vertex: common + (mesh ? indexed : quad) + inputs,
		source:
			common +
			`out vec4 pixel;
#define gl_FragColor pixel
` +
			outputs,
	};
}

export interface Geometry {
	points: Buffer;
	indices: Buffer;
}

function arrayStart({
	bytes,
	tag,
	offset,
}: {
	bytes: Buffer;
	tag: string;
	offset: number;
}) {
	const header = bytes.indexOf(Buffer.from(tag, "hex"), offset);
	if (header < 0 || header + 12 > bytes.length)
		throw new RangeError("Missing effect mesh data.");
	return header + 12;
}

export function indexedMeshData({
	bytes,
	stride,
	maxVertices = 65536,
	maxIndices = 1048576,
}: {
	bytes: Buffer;
	stride: 16 | 17 | 29;
	maxVertices?: number;
	maxIndices?: number;
}) {
	const start = arrayStart({ bytes, tag: "6e587acf18000000", offset: 0 });
	const vertices = bytes.readUInt32LE(start - 4) / stride;
	const end = start + vertices * stride * 4;
	if (
		!Number.isInteger(vertices) ||
		vertices < 3 ||
		vertices > maxVertices ||
		end > bytes.length
	)
		throw new RangeError("Invalid effect vertex buffer.");
	const indexStart = arrayStart({
		bytes,
		tag: "5f2c286b16000000",
		offset: end,
	});
	const count = bytes.readUInt32LE(indexStart - 4);
	if (
		!count ||
		count % 3 ||
		count > maxIndices ||
		indexStart + count * 2 > bytes.length
	)
		throw new RangeError("Invalid effect triangle count.");
	const indices = bytes.subarray(indexStart, indexStart + count * 2);
	for (let j = 0; j < indices.length; j += 2) {
		if (indices.readUInt16LE(j) >= vertices)
			throw new RangeError("Invalid effect vertex index.");
	}
	return { start, vertices, indices };
}

// Only pinned XY/UV planes with sixteen floats per vertex use this layout.
export function planeGeometry({ bytes }: { bytes: Buffer }): Geometry {
	const { start, vertices, indices } = indexedMeshData({ bytes, stride: 16 });
	const points = Buffer.alloc(vertices * 16);
	for (let j = 0; j < vertices; j++) {
		const at = start + j * 64;
		for (const [k, offset] of [0, 4, 12, 16].entries()) {
			const value = bytes.readFloatLE(at + offset);
			if (!Number.isFinite(value))
				throw new RangeError("Invalid effect vertex.");
			points.writeFloatLE(value, j * 16 + k * 4);
		}
	}
	return { points, indices };
}
