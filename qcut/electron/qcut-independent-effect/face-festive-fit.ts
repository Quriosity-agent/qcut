import { meshObjects, meshSurface } from "./skinned-mesh.js";
import { fittedLayerVertex } from "./face-fit-layers.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

const rows = [
	[
		502, 503, 510, 511, 571, 521, 522, 527, 533, 1093, 1088, 1089, 1119, 1078,
		1079, 1070, 1071,
	],
	[
		501, 504, 509, 512, 570, 524, 523, 528, 532, 1094, 1087, 1090, 1120, 1081,
		1080, 1073, 1072,
	],
] as const;

export function festiveForehead({ bytes }: { bytes: Buffer }) {
	const [mesh] = meshObjects({ bytes });
	const { uv, indices, n } = meshSurface({ field: mesh.fields() });
	if (
		n !== 1478 ||
		indices.length !== 25344 ||
		indices.subarray(0, 6912).some((i) => i >= 1220)
	)
		throw new Error("Invalid forehead topology.");
	const points = Buffer.alloc(n * 16);
	const result = Buffer.alloc((6912 + 3 * 16 * 6) * 2);
	for (let i = 0; i < 6912; i++) result.writeUInt16LE(indices[i], i * 2);
	for (let i = 0; i < n; i++) {
		points.writeFloatLE(uv[i * 2], i * 16 + 8);
		points.writeFloatLE(uv[i * 2 + 1], i * 16 + 12);
	}
	let cursor = 6912;
	for (let layer = 1; layer <= 3; layer++) {
		for (let j = 0; j < 17; j++) {
			const a = 1427 + (layer - 1) * 17 + j,
				b = rows[0][j],
				c = rows[1][j];
			points.writeFloatLE(b, a * 16);
			points.writeFloatLE(c, a * 16 + 4);
			for (let axis = 0; axis < 2; axis++) {
				const target = uv[c * 2 + axis],
					previous = uv[b * 2 + axis];
				points.writeFloatLE(
					target + (target - previous) * layer,
					a * 16 + 8 + 4 * axis
				);
			}
			if (j === 16) continue;
			const left = layer === 1 ? c : a - 17,
				right = layer === 1 ? rows[1][j + 1] : a - 16;
			for (const k of [a, left, right, a, right, a + 1])
				result.writeUInt16LE(k, cursor++ * 2);
		}
	}
	return { points, indices: result };
}

// Linear extrapolation commutes with the projection before the perspective divide.
const foreheadVertex = fittedLayerVertex
	.replace(
		"void main(){",
		"layout(location=0) in vec2 rows;\nvec4 projectRow(int i){"
	)
	.replace("gl_Position=vec4(unpackCoord", "return vec4(unpackCoord")
	.replaceAll("gl_VertexID", "i")
	.replace(
		"if(gl_Position.w<=0.)",
		`
}
void main(){
 if(gl_VertexID<1427)gl_Position=projectRow(gl_VertexID);
 else {
  vec4 a=projectRow(int(rows.x)),b=projectRow(int(rows.y));
  gl_Position=b+float(1+(gl_VertexID-1427)/17)*(b-a);
 }
 if(gl_Position.w<=0.)`
	);

export function festiveSparkles({
	graph,
	base,
	mesh,
	shader,
	amount,
}: {
	graph: LayerGraph;
	base: number;
	mesh: Buffer;
	shader: Buffer;
	amount: number;
}) {
	const overlay = graph.stage({
		geometry: festiveForehead({ bytes: mesh }),
		vertex: foreheadVertex,
		source: fragment({ bytes: shader }).replace(
			"#define uv1 vUv",
			"in vec2 screenUV;\n#define uv1 screenUV"
		),
		inputs: { surface: -3, u_basic: base, _MainTex: -4, _MainTex1: -7 },
		uniforms: { alpha: amount, intensity: 0.5, size: 1 },
		depthClear: "transparent-replace",
	});
	return graph.blend({ background: base, foreground: overlay });
}
