import { eyeCamera, hiddenEyePlane } from "./eye-pose.js";
import { irisMask } from "./eye-glow.js";
import { pairedPlanes } from "./eye-planes.js";
import {
	projectFaceMesh,
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { rotate, type Vec } from "./face-rotation.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import type { faceGeometry } from "./tint-surface.js";
import { fragment } from "./seek-graph.js";
import { decodeRigidMesh } from "./skinned-mesh.js";

interface Canvas {
	width: number;
	height: number;
}
interface Plane {
	x: number;
	z: number;
}
// The pinned 11x11 surfaces are affine grids. Four corners retain their perspective-correct UVs.
function shape({ bytes }: { bytes: Buffer }): Plane {
	const { positions, uv } = decodeRigidMesh({ bytes });
	const x = -positions[0],
		z = positions[2];
	if (!(x > 0 && z > 0)) throw new Error("Invalid electric plane extent.");
	for (let j = 0; j < positions.length / 3; j++) {
		const dx = positions[j * 3] - (2 * uv[j * 2] - 1) * x;
		const dz = positions[j * 3 + 2] - (1 - 2 * uv[j * 2 + 1]) * z;
		if (
			!(
				Math.abs(dx) < 0.00001 &&
				Math.abs(dz) < 0.00001 &&
				positions[j * 3 + 1] === 0
			)
		)
			throw new Error("Unexpected electric plane.");
	}
	return { x, z };
}
const rotations = [-Math.PI / 4, Math.PI / 4, 0, -Math.PI / 2].map((z) =>
	rotate({ z })
);
const hidden = Array.from({ length: 8 }).flatMap(() => hiddenEyePlane);
export function electricPlanes({
	sample,
	width,
	height,
	eye,
}: Canvas & { sample: FacePropSample | null; eye: Plane }) {
	if (!sample) return { bolts: hidden, eyes: Array<number>(18).fill(0) };
	if (!sample.camera) throw new Error("Missing electric eye camera.");
	const camera = storedFaceCamera({ matrix: sample.camera });
	const bolts = [false, true].flatMap((right) =>
		rotations.flatMap((local, j) => {
			const x = right ? 3.712 : -3.727;
			const y = right ? 1.975 : 1.698;
			const sign = j === 3 ? 1 : -1;
			const offset: Vec = [x + sign * 0.09559, y + sign * 0.183604, 214.57293];
			const matrix = projectFaceMesh({
				camera: eyeCamera({ camera, local, offset }),
				width,
				height,
				offset: [0, 0, 0],
				scale: [5, 5, 15],
			});
			return [...matrix.slice(0, 4), ...matrix.slice(8)];
		})
	);
	const eyes = [false, true].flatMap(
		(right) =>
			projectFacePlane({
				width,
				height,
				camera,
				strip: { width: 400, height: 215 },
				placement: {
					offset: right ? [10.99, 4.428, 3.811] : [-10.51, 4.426753, 3.811],
					scale: [(right ? 7.5 : -7.5) * eye.x, 7.5 * eye.z],
					stretch: true,
				},
			}).rows
	);
	return { bolts, eyes };
}
const boltVertex = `#version 410 core
uniform vec4 columns[24];
uniform vec2 radius;
out vec2 vUv;
flat out int strip;
void main(){
 int base=gl_InstanceID*3;
 strip=(gl_InstanceID%4)/2;
 vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
 vUv=vec2(corner.x,1.-corner.y);
 vec2 pos=(2.*vUv-1.)*radius;
 gl_Position=columns[base]*pos.x+columns[base+1]*pos.y+columns[base+2];
}`;
function boltSource({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replace(/varying\s+vec3\s+(\w+)\s*;/g, "const vec3 $1=vec3(0.,0.,1.);")
		.replace(
			"uniform sampler2D _MainTex;",
			"uniform sampler2D _MainTex,second; flat in int strip;"
		)
		.replace(
			"texture2D(_MainTex, uvk)",
			"(strip==0?texture(_MainTex,uvk):texture(second,uvk))"
		);
}
export function electricMaterial({
	graph,
	width,
	height,
	geometry,
	shaders,
	surfaces,
	controls,
}: Canvas & {
	graph: LayerGraph;
	geometry?: ReturnType<typeof faceGeometry>;
	shaders: Buffer[];
	surfaces: Buffer[];
	controls: number[];
}) {
	if (
		!geometry ||
		shaders.length !== 5 ||
		controls.length !== 4 ||
		surfaces.length !== 3
	)
		throw new Error("Incomplete electric eye material.");
	const [first, second, eye] = surfaces.map((bytes) => shape({ bytes }));
	if (first.x !== second.x || first.z !== second.z)
		throw new Error("Inconsistent electric beam sizes.");
	const [filter, makeup, line, gaussian, mix] = shaders;
	const [color, range, intensity, grade] = controls;
	const canvas = { width, height };
	let pose: ReturnType<typeof electricPlanes>;
	const base = graph.stage({
		source: fragment({ bytes: filter }),
		inputs: { inputTex: 0, filterTex: -3 },
		uniforms: { u_Alpha: grade },
	});
	const mask = irisMask({
		graph,
		geometry,
		source: makeup,
		texture: -2,
		canvas,
		target: canvas,
	});
	const lines = graph.stage({
		geometry: {
			points: Buffer.alloc(64),
			indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
			instances: 8,
		},
		vertex: boltVertex,
		source: boltSource({ bytes: line }),
		depthClear: "particles",
		inputs: { qParticleBase: mask, _MainTex: -5, second: -6 },
		uniforms: {
			radius: [first.x, first.z],
			u_Translucency: 1,
			u_Length: 1,
			u_EmissiveColor: [1, 0.99999, 0.99999, 1],
		},
		samples: [
			{ name: "columns", width: 4, count: 24, sample: () => pose.bolts },
		],
	});
	const target = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const blur = [0, 90].reduce(
		(inputTexture, angle) =>
			graph.stage({
				...target,
				source: fragment({ bytes: gaussian }),
				inputs: { inputTexture },
				uniforms: {
					u_Delay: 0.8,
					u_ScreenParams: [target.width, target.height],
					angle,
					blur_size: 0.5 + 1.5 * range,
					intensity: angle === 0 ? 1 : 2.5,
				},
			}),
		lines
	);
	const eyes = graph.stage({
		source: layerShader({
			body: `uniform sampler2D art;
 ${pairedPlanes}
 void main(){
  vec4 a=projectedImage(art,0),b=projectedImage(art,3);
  pixel=b+a*(1.-b.a);
 }`,
		}),
		inputs: { art: -7 },
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 6, sample: () => pose.eyes }],
	});
	const output = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: {
			inputTex: base,
			srcTex: eyes,
			eyeLineTex: blur,
			srcEyeLineTex: lines,
			colTex: -4,
		},
		uniforms: {
			u_Index: color,
			u_EyeLightStrength: 0.7,
			u_SrcStrength: 1 + intensity,
			u_Alpha: 0.5,
		},
	});
	return {
		output,
		update({ sample }: { sample: FacePropSample | null }) {
			pose = electricPlanes({ ...canvas, eye, sample });
		},
	};
}
