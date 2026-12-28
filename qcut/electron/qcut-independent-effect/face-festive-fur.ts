import { rigLighting } from "./rig-optics.js";
import { animatedVertex } from "./rig-batch.js";

interface FurStyle {
	material: Buffer;
	force: number;
	offset: number;
}
export function furUniforms({ styles }: { styles: FurStyle[] }) {
	return styles.flatMap(({ material, force, offset }) => {
		const values = rigLighting({
			material,
			keys: [
				"FurLength",
				"FurColor",
				"FurMaskScale",
				"FurThickness",
				"FurThickness_B",
				"FurThickness_T",
				"FurThickness_B2T",
				"NoisePow",
				"AOColor",
				"LightFilter",
				"RimIntensity",
				"IBLRotation",
				"IBLExposure",
				"ForcePow",
			],
		});
		const scalar = (key: string) => {
			const value = values["u_" + key];
			if (typeof value !== "number")
				throw new RangeError("Invalid fur material.");
			return value;
		};
		const color = (key: string) => {
			const value = values["u_" + key];
			if (!Array.isArray(value)) throw new RangeError("Invalid fur color.");
			return value.slice(0, 3);
		};
		return [
			scalar("FurLength"),
			scalar("NoisePow"),
			force,
			scalar("ForcePow"),
			scalar("FurThickness_B"),
			scalar("FurThickness_T"),
			scalar("FurThickness_B2T"),
			scalar("FurThickness"),
			...color("FurColor"),
			scalar("FurMaskScale"),
			...color("AOColor"),
			scalar("LightFilter"),
			scalar("IBLRotation"),
			scalar("IBLExposure"),
			scalar("RimIntensity"),
			offset,
		];
	});
}

// One style per 16 shell rows, starting after the hard surface slots.
const furLayout = `
uniform vec4 coat[10];

uniform float u_ColorDirFactor;
float strandHash(float x){return fract(sin(x)*43758.5453);}
float strandNoise(vec3 v){
 vec3 c=floor(v), t=smoothstep(0.,1.,fract(v));
 float i=dot(c,vec3(1.,57.,113.));
 vec4 h=vec4(i)+vec4(0.,57.,113.,170.);
 vec4 q=mix(vec4(strandHash(h.x),strandHash(h.y),strandHash(h.z),strandHash(h.w)),
 vec4(strandHash(h.x+1.),strandHash(h.y+1.),strandHash(h.z+1.),strandHash(h.w+1.)),t.x);
 return mix(mix(q.x,q.y,t.y),mix(q.z,q.w,t.y),t.z);
}
vec3 strandOffset(vec3 n,vec3 p,vec4 shape,float t,vec3 direction){
 vec3 side=vec3(-n.z,0.,n.x);
 side=length(side)>.0001?normalize(side):vec3(1.,0.,0.);
 vec3 up=cross(side,n);
 float bend=length(n.xz)*shape.z*pow(t,shape.w)*(1.5-t);
 vec3 dir=normalize(direction*t*shape.x+up*bend);
 float angle=3.14159265/max(strandNoise(p),.000001)+t;
 return normalize(dir+shape.y*(side*sin(angle)+up*cos(angle)))*t*shape.x;
}
`;

// Both hat meshes bind the color attribute at byte zero of the position stream.
const hatDirection = `
 vec3 encoded=p.xyz*2.-1.;
 if(dot(p.xyz,p.xyz)>0. && dot(encoded,encoded)>0.){
   vec3 axis=normalize(normalMatrix*encoded);
   direction=normalize(mix(n,axis,u_ColorDirFactor));
 }`;

export function coatVertex({
	rows,
	viewZ = 40,
	trim = false,
}: {
	rows: number;
	viewZ?: number;
	trim?: boolean;
}) {
	return animatedVertex({ rows })
		.replace("uniform vec2 lens;", "uniform vec2 lens;" + furLayout)
		.replace(
			"float w=-world.z;",
			`
 int coatIndex=part<21?0:5;
 float level=.05*float(max(part-5,0)%16);
 if(level>0.){
 mat3 normalMatrix=transpose(inverse(mat3(model)));
 vec3 n=normalize(normalMatrix*triple(i));
 vec3 direction=n;
 ${trim ? hatDirection : ""}
 world+=strandOffset(n,p.xyz,coat[coatIndex],level,direction);
 }
 float w=-world.z;`
		)
		.replace(
			"world+vec3(0.,0.,40.)",
			"world+vec3(0.,0.," + viewZ.toFixed(4) + ")"
		);
}

export const coatShader = `
uniform vec4 coat[10];
`;
export const coatBody = `
 vec3 n=normalize(varWorldNormal);
 vec4 mask=coat[coatIndex+1],base=coat[coatIndex+2],ao=coat[coatIndex+3],env=coat[coatIndex+4];
 vec2 p=uv+coatShift(uv,level,env.w)/base.w;
 float sampleMask=coatNoise(fract(p*base.w));
 float size=mix(pow(sampleMask,mask.x*mask.w),pow(sampleMask,mask.y*mask.w),pow(level*1.3333,mask.z*10.));
 float alpha=level==0.?1.:min(1.,pow(1.1-level,3.)-1.+size);
 if(alpha<=.000001)discard;
 vec3 color=GammaToLinear(coatAlbedo(p))*base.rgb;
 vec3 direct=extra;
 for(int j=0;j<AE_DirLightNum;j++){
 float vis=clamp(dot(n,-u_DirLightsDirection[j])+level*ao.w,0.,1.);
 direct+=u_DirLightsColor[j]*u_DirLightsIntensity[j]*vis;
 }
 vec3 shadow=mix(ao.rgb,vec3(1.),min(level*1.3333+.2,1.));
 float view=1.-max(0.,dot(n,normalize(u_WorldSpaceCameraPos-varWorldPosition)));
 float rim=view*view*mix(max(0.,dot(n,-u_DirLightsDirection[0])),1.,.3)*pow(level,1.5);
 vec3 lit=color*((ambient*env.y+direct)*shadow+ambient*rim*rim*env.z);
 pixel=vec4(LinearToGamma(LinearToneMapping(lit))*alpha,alpha);
`;
