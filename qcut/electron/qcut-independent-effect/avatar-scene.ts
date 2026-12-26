import { avatarPbr } from "./avatar-pbr.js";
import { avatarAttributes, vertexStride } from "./avatar-mesh.js";
import type { AvatarFrame } from "./avatar-stream.js";
import { type AvatarProfile, prepareAvatar } from "./avatar-material.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { EffectSession } from "./session.js";

export function avatarTransforms({
	profile,
	camera,
	size,
}: {
	profile: AvatarProfile;
	camera: readonly number[];
	size: number;
}) {
	const [start, end] = profile.scale;
	const scale = start + (end - start) * Math.fround(size);
	return profile.parts.flatMap(({ offset = [0, 0, 0], pitch = 0, yaw = 0 }) => {
		const angle = (pitch * Math.PI) / 180;
		const c = Math.cos(angle),
			s = Math.sin(angle);
		const h = (yaw * Math.PI) / 180;
		const co = Math.cos(h),
			si = Math.sin(h);
		const local = profile.translation.map((x, i) => x + scale * offset[i]);
		return [0, 1, 2].flatMap((i) => {
			const x = camera[3 * i],
				y = camera[3 * i + 1],
				z = camera[3 * i + 2];
			return [
				(x * co - z * si) * scale,
				(y * c + (x * si + z * co) * s) * scale,
				((x * si + z * co) * c - y * s) * scale,
				camera[9 + i] + x * local[0] + y * local[1] + z * local[2],
			];
		});
	});
}

export function avatarExpressions({
	initial,
	direct,
}: {
	initial: Float32Array;
	direct: boolean;
}) {
	let values = initial;
	return ({
		acquired,
		expressions,
	}: Pick<AvatarFrame, "acquired" | "expressions">) => {
		// Delayed rigs keep their last deformed surface when a track is reacquired.
		if (direct || !acquired) values = expressions;
		return values;
	};
}

function avatarVertex({ parts }: { parts: number }) {
	return `#version 410 core
${avatarAttributes}
uniform vec4 transforms[${3 * parts}];
uniform vec2 lens;
out vec3 world,N,T,B;
out vec2 uv,varScreenCoord;
flat out int part;
void main(){
 int i=gl_VertexID*${vertexStride};
 part=int(positionZPart.y);
 int row=3*part;
 vec4 p=vec4(deform(i),1.);
 world=vec3(dot(transforms[row],p),dot(transforms[row+1],p),dot(transforms[row+2],p));
 mat3 rotation=transpose(mat3(transforms[row].xyz,transforms[row+1].xyz,transforms[row+2].xyz));
 vec3 n=triple(i),t=triple(i+3);
 N=normalize(rotation*n);
 T=rotation*t;
 B=rotation*(cross(n,t)*attributeValue(i+6));
 uv=vec2(attributeValue(i+7),1.-attributeValue(i+8));
 float w=-world.z;
 gl_Position=vec4(world.xy*lens,1.00001991*w-.20000199,w);
 varScreenCoord=gl_Position.xy/w;
}`;
}

const shaded = `#version 410 core
uniform sampler2D colorA,normalA,glossA,colorB,normalB,glossB;
uniform vec4 lights[6];
uniform float power;
in vec3 world,N,T,B;
in vec2 uv;
flat in int part;
out vec4 pixel;
void main(){
 if(!gl_FrontFacing)discard;
 vec4 paint=part==0?texture(colorA,uv):texture(colorB,uv);
 vec3 normalMap=part==0?texture(normalA,uv).rgb:texture(normalB,uv).rgb;
 float gloss=part==0?texture(glossA,uv).r:texture(glossB,uv).r;
 int k=3*part;
 vec4 low=lights[k],high=lights[k+1],shine=lights[k+2];
 mat3 basis=mat3(normalize(T),normalize(B),normalize(N));
 vec3 n=normalize(basis*(2.*normalMap-1.));
 vec3 light=vec3(0.,.42261826,.9063078);
 float edge=smoothstep(low.w-.5*high.w,low.w+.5*high.w,max(0.,dot(n,light)));
 vec3 diffuse=.5*pow(paint.rgb,vec3(2.2))*mix(low.rgb,high.rgb,edge);
 vec3 halfVector=normalize(light-normalize(world));
 float highlight=pow(max(0.,dot(n,halfVector)),128.*shine.w);
 vec3 rgb=power*(diffuse+2.*highlight*gloss*shine.rgb);
 pixel=vec4(pow(rgb,vec3(.4545454)),paint.a);
}`;

const unlit = `#version 410 core
in vec2 uv;
flat in int part;
uniform sampler2D mapA,mapB,mapC;
out vec4 pixel;
void main(){
 if(!gl_FrontFacing)discard;
 pixel=part==0?texture(mapA,uv):part==1?texture(mapB,uv):texture(mapC,uv);
}`;

function surfaceProgram({
	profile,
	assets,
}: {
	profile: AvatarProfile;
	assets: Awaited<ReturnType<typeof prepareAvatar>>;
}): {
	source: string;
	inputs: Record<string, number>;
	uniforms: Record<string, number | number[]>;
} {
	switch (profile.shading) {
		case "unlit":
			return {
				source: unlit,
				inputs: { mapA: -2, mapB: -3, mapC: -4 },
				uniforms: {},
			};
		case "standard":
		case "radiance":
			if (!assets.fragment) throw new Error("Missing avatar surface program.");
			return avatarPbr({
				shader: assets.fragment,
				material: assets.material,
				standard: profile.shading === "standard",
			});
		default:
			return {
				source: shaded,
				inputs: {
					colorA: -2,
					normalA: -3,
					glossA: -4,
					colorB: -5,
					normalB: -6,
					glossB: -7,
				},
				uniforms: { power: profile.power },
			};
	}
}

export async function openAvatar({
	profile,
	values,
	width,
	height,
	signal,
	readAvatar,
}: {
	profile: AvatarProfile;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
	signal: AbortSignal;
	readAvatar: () => AvatarFrame | null;
}): Promise<EffectSession> {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		prepareAvatar({ profile, signal }),
	]);
	const size = values[0] ?? profile.defaultValue;
	const parts = profile.parts.length;
	const graph = layerGraph({ width, height });
	let transforms: number[] = [];
	let expressions: Float32Array = assets.values;
	const update = avatarExpressions({
		initial: expressions,
		direct: profile.direct,
	});
	const program = surfaceProgram({ profile, assets });
	const foreground = graph.stage({
		geometry: assets.geometry,
		depthClear:
			profile.samples === 2 ? "transparent-msaa2" : "transparent-replace",
		inputs: {
			attributesImage: -1,
			...program.inputs,
		},
		uniforms: {
			lens: [32 / 9, ((32 / 9) * width) / height],
			...program.uniforms,
		},
		vertex: avatarVertex({ parts }),
		source: program.source,
		samples: [
			{ name: "expressions", width: 4, count: 13, sample: () => expressions },
			{
				name: "transforms",
				width: 4,
				count: parts * 3,
				sample: () => transforms,
			},
			...(assets.lighting.length
				? [
						{
							name: "lights",
							width: 4 as const,
							count: parts * 3,
							sample: () => assets.lighting,
						},
					]
				: []),
		],
	});
	graph.blend({ foreground, background: 0 });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: assets.textures,
		},
		pixels: [...assets.pixels, ...graph.geometry],
		bypass: () => !readAvatar(),
		prepare: ({ seconds, duration }) => {
			const frame = readAvatar();
			if (!frame) throw new Error("Missing avatar pose.");
			transforms = avatarTransforms({ profile, camera: frame.camera, size });
			expressions = update(frame);
			return graph.timing({ seconds, duration, time: seconds });
		},
	});
}
