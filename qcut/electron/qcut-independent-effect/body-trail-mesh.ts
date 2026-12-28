import type { BodyPose } from "./effect-pose.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import type { BODY_TRAILS } from "./body-trail-presets.js";
import { trailMotion } from "./body-trail-motion.js";
import { TRAIL_NODES } from "./body-trail-strip.js";
import { materialGlsl } from "./seek-graph.js";

const sides = TRAIL_NODES * 2;
const segments = TRAIL_NODES - 1;
const capacity = 40;
function instances({ strip }: { strip: boolean }) {
	return {
		points: Buffer.alloc(64),
		indices: Buffer.from(
			new Uint16Array(strip ? [1, 2, 0, 1, 3, 2] : [0, 1, 2, 2, 1, 3]).buffer
		),
		instances: strip ? segments * 2 : capacity,
	};
}

const stripVertex = `#version 410 core
uniform vec4 rightTrail[${sides}],leftTrail[${sides}],qClock;
out vec2 g_vary_uv0;
out float confidence;
void main(){
 bool left=gl_InstanceID>=${segments};
 int segment=gl_InstanceID%${segments};
 int k=segment*2;
 bool reverse=(left?leftTrail[k+2].w:rightTrail[k+2].w)<0.;
 int corner=reverse&&gl_VertexID<2?1-gl_VertexID:gl_VertexID;
 vec4 p=left?leftTrail[k+corner]:rightTrail[k+corner];
 float across=float(corner%2);
 g_vary_uv0=vec2(p.z,p.w<0.?across:1.-across);
 confidence=p.w<0.?-1.-p.w:p.w;
 float count=left?qClock.z:qClock.y;
 gl_Position=float(segment+1)<count?vec4(p.x*qClock.x,p.y,0.,1.):vec4(2.,2.,0.,1.);
}`;
const spriteVertex = `#version 410 core
uniform vec4 sprites[${capacity * 2}],qClock;
out vec4 v_color;
out vec2 v_texCoord;
void main(){
 vec4 info=sprites[gl_InstanceID*2];
 vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
 float c=cos(info.w),s=sin(info.w);
 vec2 p=info.xy+mat2(c,s,-s,c)*(corner-.5)*info.z;
 v_texCoord=vec2(corner.x,1.-corner.y);
 v_color=vec4(1.,1.,1.,sprites[gl_InstanceID*2+1].x);
 gl_Position=vec4(p.x*qClock.x,p.y,0.,1.);
}`;

function shade({ bytes, strip }: { bytes: Buffer; strip: boolean }) {
	const body = materialGlsl({ bytes })
		.replace(/\bvarying\b/g, "in")
		.replace(
			"uniform float u_Alpha;",
			"in float confidence;\n#define u_Alpha confidence\n"
		);
	if (strip && !body.includes("in float confidence;"))
		throw new Error("Missing trail confidence.");
	return `#version 410 core
out vec4 pixel;
#define gl_FragColor pixel
#define texture2D texture
${body}`;
}

export function trailPair({
	graph,
	bytes,
	size,
	base,
	uniforms,
	read,
	aspect,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	size?: { width: number; height: number };
	base?: number;
	uniforms: Record<string, number | number[]>;
	read: (frame: FrameTime) => { right: number[]; left: number[] };
	aspect: number;
}) {
	const right = new Float32Array(sides * 4);
	const left = new Float32Array(sides * 4);
	return graph.stage({
		...size,
		geometry: instances({ strip: true }),
		depthClear: "particles",
		vertex: stripVertex,
		source: shade({ bytes, strip: true }),
		inputs: base === undefined ? {} : { qParticleBase: base },
		uniforms: { u_Range: [0.7, 0.9], ...uniforms },
		clock: (frame) => {
			const data = read(frame);
			right.fill(0).set(data.right);
			left.fill(0).set(data.left);
			return [1 / aspect, data.right.length / 8, data.left.length / 8];
		},
		samples: [
			{ name: "rightTrail", width: 4, count: sides, sample: () => right },
			{ name: "leftTrail", width: 4, count: sides, sample: () => left },
		],
	});
}

export function trailMeshes({
	graph,
	aspect,
	readPose,
	profile,
	shaders,
}: {
	graph: LayerGraph;
	aspect: number;
	readPose?: () => BodyPose | null;
	profile: (typeof BODY_TRAILS)[number];
	shaders: readonly Buffer[];
}) {
	const motion = trailMotion({ profile, aspect });
	const particles = new Float32Array(capacity * 8);
	let active = false,
		keep = false;
	const strip = trailPair({
		graph,
		aspect,
		bytes: shaders[0],
		uniforms: {
			u_ColorTrail: [...profile.tail],
			u_ColorHead: [...profile.head],
			u_Intensity: profile.power,
		},
		read: (frame) => {
			const data = motion.update({ ...frame, pose: readPose?.() ?? null });
			active = data.active;
			keep = data.keep;
			particles.fill(0).set(data.sprites);
			return data;
		},
	});
	function sprites({ base }: { base: number }) {
		// Fire writes particles to a different target after the final glow has been sampled.
		if (profile.sheet === "fire") return base;
		return graph.stage({
			geometry: instances({ strip: false }),
			depthClear: "particles",
			vertex: spriteVertex,
			source: shade({ bytes: shaders[1], strip: false }),
			inputs: { _tex1: -1, qParticleBase: base },
			uniforms: {
				u_alpha: 1,
				...(profile.sheet === "notes"
					? {}
					: { u_Num: profile.sheet === "symbols" ? 8 : 2 }),
			},
			clock: () => [1 / aspect],
			samples: [
				{
					name: "sprites",
					width: 4,
					count: capacity * 2,
					sample: () => particles,
				},
			],
		});
	}
	return { strip, sprites, active: () => active, keep: () => keep };
}
