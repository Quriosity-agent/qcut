import { faceColor } from "./face-color.js";
import { layerShader } from "./layer-composition.js";
import { faceMaterialDraw, type FaceMaterial } from "./lumi-face-material.js";
import type { SeekFaceProfile } from "./seek-face.js";

interface Placement {
	anchor?: SeekFaceProfile["rig"]["anchor"];
}

function spriteMask({ masked, anchor }: Placement & { masked: boolean }) {
	if (!masked || anchor === "burst") return "";
	if (anchor === "heart" || anchor === "sun")
		return `float background=base.a*(1.-texture(portrait,vec2(vUv.x,1.-vUv.y)).r);
 top=vec4((top.rgb+base.rgb*(1.-top.a))*background,background);`;
	return `if(masked){
  vec3 overlay=base.rgb+min(base.rgb,1.-base.rgb)*(2.*top.rgb-top.a);
  float alpha=base.a*(1.-texture(portrait,vec2(vUv.x,1.-vUv.y)).r);
  top=vec4(overlay*alpha,alpha);
 }`;
}
function composite({
	anchor,
	material,
}: Placement & { material?: FaceMaterial }) {
	// Burst composites the rounded offscreen alpha a second time, after a hard foreground cut.
	if (anchor === "burst")
		return "vec4(mix(base.rgb,accum.rgb,accum.a*(1.-step(.1,texture(portrait,vec2(vUv.x,1.-vUv.y)).r))),base.a)";
	if (anchor === "eyes" || anchor === "flame")
		return "vec4(base.rgb+(1.-base.rgb)*accum.rgb,base.a)";
	// The track compositor applies clip opacity after the sprite pass.
	return material ? "accum" : "vec4(accum.rgb+base.rgb*(1.-accum.a),base.a)";
}

export function facePropShader({
	spriteScale,
	anchor,
	material,
	weighted,
	sources,
	masked,
	lumi,
}: Placement & {
	spriteScale?: number;
	material?: FaceMaterial;
	sources: number[];
	masked: boolean;
	lumi: boolean;
	weighted: boolean;
}) {
	const layers = sources.length;
	// The shadow surface uses premultiplied coverage, the foreground uses source alpha twice.
	const coverage =
		anchor === "lettering"
			? "(row==0?top.a:top.a*top.a)"
			: lumi || anchor === "chin"
				? "top.a"
				: "top.a*top.a";
	const blend = `vec4(top.rgb,${coverage})+accum*(1.-top.a)`;
	const indices = Array.from({ length: layers }, (_, i) => i);
	const draw = material
		? faceMaterialDraw({ sources, material })
		: indices
				.map(
					(i) =>
						`drawSprite(tex${sources[i]},${i * 4},qClock[${i}],${i === 0 && masked});`
				)
				.join("\n");
	// A lumi-alpha draw into a transparent surface weights alpha twice.
	// The native pipeline rounds that intermediate surface before each layer.
	return layerShader({
		body: `
uniform sampler2D baseImage,${Array.from(new Set(sources))
			.map((i) => "tex" + i)
			.join(",")};
${anchor === "lettering" ? "uniform sampler2D tex2,tex3;" : ""}
${masked ? "uniform sampler2D portrait;" : ""}
uniform vec3 plane[${layers * 4}];
vec4 base,accum;
void drawSprite(sampler2D sprite,int row,float amount,bool masked){
 vec3 p=vec3(2.*${spriteScale && spriteScale !== 1 ? `(qExtra.xy+(vUv-qExtra.xy)/${spriteScale.toFixed(8)})` : "vUv"}-1.,1.);
 float depth=dot(plane[row+2],p);
 if(depth<=0.)return;
 vec2 local=vec2(dot(plane[row],p),dot(plane[row+1],p))/depth;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 ${
		lumi
			? `
 // The vertex shader divides by W before rasterization. Interpolate the
 // two triangles in screen space along the mesh diagonal.
 vec3 z=plane[row+3];
 float xy=abs(local.x+local.y)-1.;
 local=depth*(local*z.z+z.xy+z.yx*xy);
 `
			: ""
 }
 ${faceColor({ anchor })}
 ${weighted ? "top.a=clamp(top.a*amount,0.,1.);top*=top.a;" : "top*=amount;"}
 ${spriteMask({ masked, anchor })}
 ${anchor === "storm" ? "if(row==0){top=vec4(base.rgb*(1.-top.a+top.rgb),base.a);}" : ""}
 accum=${anchor === "sun" ? blend : `roundEven(255.*(${blend}))/255.`};
}
void main(){
 base=texture(baseImage,vUv);
 ${material?.backdrop ? "" : "if(qClock.w==0.){pixel=base;return;}"}
 accum=vec4(0.);
 ${draw}
 pixel=${composite({ anchor, material })};
}`,
	});
}
