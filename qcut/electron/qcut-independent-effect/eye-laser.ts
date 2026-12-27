import { rigidSurface } from "./face-surface.js";
import { inversePlane, type FacePropSample } from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { heartsPerEye, laserMotion } from "./eye-laser-motion.js";
import { irisMask } from "./eye-glow.js";
import type { faceGeometry } from "./tint-surface.js";

function beamGeometry({ bytes, paired }: { bytes: Buffer; paired: boolean }) {
	const geometry = rigidSurface({ bytes });
	const count = geometry.points.length / 16;
	if (!paired) return geometry;
	if (count > 32768) throw new RangeError("Oversized laser surface.");
	const second = Buffer.from(geometry.indices);
	for (let i = 0; i < second.length; i += 2)
		second.writeUInt16LE(second.readUInt16LE(i) + count, i);
	return {
		points: Buffer.concat([geometry.points, geometry.points]),
		indices: Buffer.concat([geometry.indices, second]),
	};
}

const beamVertex = `#version 410 core
layout(location=0) in vec2 xy;
layout(location=1) in vec2 zw;
uniform int stride;
uniform vec4 columns[8];
out vec2 vUv;
void main(){
 int start=(gl_VertexID/stride)*4;
 mat4 camera=mat4(columns[start],columns[start+1],columns[start+2],columns[start+3]);
 gl_Position=camera*vec4(xy,zw);
 vUv=vec2(0.);
}`;

function artVertex({ instances }: { instances: number }) {
	return `#version 410 core
uniform vec4 planes[${instances * 3}];
flat out int ownPlane;
out vec2 vUv;
void main(){
 int base=(gl_VertexID/4)*3; ownPlane=base;
 vec2 corner=vec2(gl_VertexID%2,(gl_VertexID%4)/2);
 vec2 point=corner*2.-1.;
 gl_Position=point.x*planes[base]+point.y*planes[base+1]+planes[base+2];
 gl_Position.z=0.;
 vUv=vec2(corner.x,1.-corner.y);
}`;
}

function overlaps({ sprites }: { sprites: number[] }) {
	const rows: number[] = [];
	for (let i = 0; i < sprites.length; i += 12) {
		const [a, b, , c, d, e, , f, g, h, , j] = sprites.slice(i, i + 12);
		rows.push(
			...inversePlane({
				columns: [
					[a, b, c],
					[d, e, f],
					[g, h, j],
				],
			})
		);
	}
	return rows;
}
// Overlapping hearts replace RGB in draw order while adding their alpha in RGBA8.
function artSource({ bytes, instances }: { bytes: Buffer; instances: number }) {
	const base = fragment({ bytes });
	if (instances === 1) return base;
	return (
		base.replace("void main()", "void current()") +
		`
 flat in int ownPlane;
 uniform vec3 other[${instances * 3}];
 uniform vec2 size;
 void main(){
  current();
  vec3 ndc=vec3(2.*gl_FragCoord.xy/size-1.,1.);
  for(int j=0;j<${instances * 3};j+=3){
   if(j==ownPlane)continue;
   float z=dot(ndc,other[j+2]);
   if(z<=0.||z>10.)continue;
   vec2 pos=vec2(dot(ndc,other[j]),dot(ndc,other[j+1]));
   if(any(greaterThan(abs(pos),vec2(z))))continue;
   pixel.a+=roundEven(255.*texture(_MainTex,.5+pos*vec2(.5,-.5)/z).a)/255.;
  }
 }`
	);
}
export function laserMaterial({
	graph,
	width,
	height,
	style,
	geometry,
	cylinder,
	shaders,
	controls,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	style?: "hearts" | "streak";
	geometry?: ReturnType<typeof faceGeometry>;
	cylinder?: Buffer;
	shaders: Buffer[];
	controls: number[];
}) {
	const paired = style === "hearts";
	if (
		!style ||
		!geometry ||
		!cylinder ||
		shaders.length !== 6 ||
		controls.length !== (paired ? 4 : 3)
	)
		throw new Error("Incomplete laser eye material.");
	const [filter, intensity, color, speed] = controls;
	const [makeup, beam, blur, bloom, composite, art] = shaders;
	const motion = laserMotion({ width, height, speed });
	let state: ReturnType<typeof motion>;
	const surface = beamGeometry({ bytes: cylinder, paired });
	const light = graph.stage({
		geometry: surface,
		vertex: beamVertex,
		source: fragment({ bytes: beam }).replace(
			/varying\s+float\s+self_z\s*;/,
			""
		),
		depthClear: "transparent-replace",
		inputs: {},
		uniforms: {
			hsv: [color, 0.85, paired ? 0.1 : 0.05],
			stride: surface.points.length / (paired ? 32 : 16),
		},
		samples: [
			{ name: "columns", width: 4, count: 8, sample: () => state.beams },
		],
	});
	const instances = paired ? heartsPerEye * 2 : 1;
	const sprites = graph.stage({
		geometry: {
			points: Buffer.alloc(64 * instances),
			indices: Buffer.from(
				Uint16Array.from(
					{ length: instances * 6 },
					(_, i) => Math.floor(i / 6) * 4 + [0, 1, 2, 2, 1, 3][i % 6]
				).buffer
			),
		},
		vertex: artVertex({ instances }),
		source: artSource({ bytes: art, instances }),
		depthClear: "transparent-replace",
		inputs: { _MainTex: -5 },
		uniforms: paired ? { size: [width, height] } : {},
		samples: [
			{
				name: "planes",
				width: 4,
				count: instances * 3,
				sample: () => state.sprites,
			},
			...(paired
				? [
						{
							name: "other",
							width: 3 as const,
							count: instances * 3,
							sample: () => overlaps(state),
						},
					]
				: []),
		],
	});
	const canvas = { width, height };
	const mask = ({ texture }: { texture: number }) =>
		irisMask({
			graph,
			geometry,
			source: makeup,
			texture,
			canvas,
			target: canvas,
		});
	const rim = mask({ texture: -2 });
	const whites = mask({ texture: -3 });
	const target = {
		width: Math.max(1, Math.floor(width * 0.4)),
		height: Math.max(1, Math.floor(height * 0.4)),
	};
	const blurred = [0, 90, 90, 90].reduce(
		(inputTexture, angle) =>
			graph.stage({
				...target,
				source: fragment({ bytes: blur }),
				inputs: { inputTexture },
				uniforms: {
					u_ScreenParams: [target.width, target.height],
					angle,
					blur_size: paired ? 1.53 : 0.85,
					intensity: paired ? 1.3 : 1.9,
				},
			}),
		light
	);
	const eyeTex = graph.stage({
		source: fragment({ bytes: bloom, replace: { face_center: "qClock.xy" } }),
		inputs: { oriTex: light, blurTex: blurred },
		uniforms: {
			u_ScreenParams: [width, height],
			intensity: paired ? [0.5, 1.95] : [0.8, 1.76],
		},
		clock: () => state.center,
	});
	const output = graph.stage({
		source: fragment({ bytes: composite }),
		inputs: {
			humanTex: 0,
			eyeTex,
			filterTex: -4,
			sucai1Tex: sprites,
			sucai2Tex: rim,
			sucai3Tex: whites,
		},
		uniforms: {
			eye_alpha: intensity,
			filter_alpha: filter,
			hsv: [color, paired ? 1 : 0.51, 1],
		},
	});
	return {
		output,
		update({
			sample,
			seconds,
		}: {
			sample: FacePropSample | null;
			seconds: number;
		}) {
			state = motion({ sample, seconds });
		},
	};
}
