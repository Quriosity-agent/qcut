import type { SeekFaceProfile } from "./seek-face.js";

export function faceColor({
	anchor,
}: {
	anchor?: SeekFaceProfile["rig"]["anchor"];
}) {
	const plain = "vec4 top=texture(sprite,.5+vec2(.5,-.5)*local);";
	if (anchor === "lettering")
		return (
			plain +
			`
 if(row>0&&top.a>0.){
  vec3 rgb=clamp(top.rgb/top.a,0.,1.);
  vec3 a=texture(tex3,vec2(qExtra.w,.5)).rgb;
  vec3 b=texture(tex2,vec2(qExtra.w,.5)).rgb;
  top.rgb=mix(mix(mix(rgb,a,rgb.r),b,rgb.g),b,rgb.b)*top.a;
 }`
		);
	if (anchor === "flame")
		return (
			plain +
			`
 float angle=qExtra.z*6.28318530718;
 float c=cos(angle),s=sin(angle)*.57735;
 vec3 shift=vec3(c,-s,s)+(1.-c)*.33333;
 top.rgb=clamp(mat3(shift,shift.zxy,shift.yzx)*top.rgb,0.,1.);`
		);
	if (anchor !== "eye-bar" && anchor !== "light-bar") return plain;
	const light = anchor === "light-bar";
	const color = light
		? `
 float time=qExtra.x*(qExtra.y*5./6.+1./6.);
 vec2 uv=vUv;
 // The tilted second plane interpolates the four projected UVs across its diagonal.
 if(row>0){
    mat3 screen=inverse(transpose(mat3(plane[row],plane[row+1],plane[row+2])));
    vec3 a=screen[2]-screen[0]-screen[1],b=screen[2]+screen[0]-screen[1];
    vec3 c=screen[2]-screen[0]+screen[1],d=screen[2]+screen[0]+screen[1];
    if(min(min(abs(a.z),abs(b.z)),min(abs(c.z),abs(d.z)))<1.e-6)return;
    float xy=abs(local.x+local.y)-1.;
    vec4 wt=.25*(1.+local.x*vec4(-1,1,-1,1)+local.y*vec4(-1,-1,1,1)+xy*vec4(1,-1,-1,1));
    uv=.5+.5*(a.xy*(wt.x/a.z)+b.xy*(wt.y/b.z)+c.xy*(wt.z/c.z)+d.xy*(wt.w/d.z));
 }
 vec4 source=texture(baseImage,uv);
 float shade=dot(source.rgb,vec3(.3,.59,.11));
 vec3 tint=texture(sprite,vec2(fract(shade+time),0.)).rgb;
 vec3 seed=vec3(uv,time);
 vec3 noise=vec3(dot(seed,vec3(127.1,311.7,74.7)),dot(seed,vec3(269.5,183.3,246.1)),dot(seed,vec3(113.5,271.9,124.6)));
 tint+=fract(sin(noise)*43758.5453123)*.2*qExtra.z;
 tint*=qExtra.w;
 alpha*=qExtra.w*source.a;`
		: `
 float t=fract(qExtra.z+qExtra.y*2.*qExtra.x);
 vec3 tint=qExtra.z<=.005?vec3(.04):texture(sprite,vec2(t,.5)).rgb;`;
	return `vec2 edge=1.-smoothstep(vec2(${light ? ".89" : ".888"}),vec2(.9),abs(local)*.5+.5);
 float alpha=edge.x*edge.y;
 ${color}
 vec4 top=vec4(clamp(tint,0.,1.)*alpha,alpha);`;
}
