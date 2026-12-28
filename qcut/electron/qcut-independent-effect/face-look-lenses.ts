import type { FacePropSample } from "./face-prop-transform.js";
import { faceSurfaceVertex } from "./tint-surface.js";
import { fittedLayerVertex } from "./face-fit-layers.js";
import { layerShader } from "./layer-composition.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { fragment } from "./seek-graph.js";
import type { LookDraw } from "./face-look.js";

const lensCoordinates = `
${surfaceCoordinates}
vec2 eye(int vertex){
 int i=vertex*3;
 return vec2(unpackCoord(ivec2(i,0)),canvas.y-unpackCoord(ivec2(i+1,0)));
}
bool lens(out vec2 delta,out float distanceToEyes,out float radius){
 vec2 l=eye(0),r=eye(39);
 vec2 d=r-l;
 distanceToEyes=length(d);
 if(distanceToEyes<1.)return false;
 vec2 p=gl_FragCoord.xy;
 int id=distance(p,l)<distance(p,r)?0:39;
 vec2 center=eye(id);
 radius=.5*(length(eye(id+1)-center)+length(eye(id+10)-center));
 if(radius<1.)return false;
 vec2 axis=d/distanceToEyes;
 delta=(p-center)*mat2(axis,vec2(axis.y,-axis.x));
 return true;
}`;

export function heartIris({
	graph,
	assets,
	width,
	height,
	values,
	base,
}: LookDraw & { base: number }) {
	const [opacity = 0.7, range = 0.5] = values;
	const eyes = graph.stage({
		vertex: faceSurfaceVertex,
		geometry: assets.eyes,
		depthClear: "transparent-replace",
		inputs: {
			base,
			surface: -1,
			iris: -3,
			staticHeart: -8,
			cutout: -9,
			shadow: -10,
			shimmer: -11,
			animation: -5,
		},
		uniforms: { canvas: [width, height], opacity, range },
		source: layerShader({
			body: `
 uniform vec2 canvas;
 uniform float opacity,range;
 uniform sampler2D base,staticHeart,cutout,animation,shadow,shimmer;
 ${lensCoordinates.replace("sampler2D surface;", "sampler2D iris;").replace("texelFetch(surface,", "texelFetch(iris,")}
 void main(){
 vec4 src=texture(base,gl_FragCoord.xy/canvas);
 vec2 parts=(vUv-vec2(.275,.44))/vec2(.45,.23);
 parts.y=1.-parts.y;
 vec4 powder=texture(shadow,parts);
 vec3 color=src.rgb*(1.+(powder.rgb-powder.a)*opacity);
 vec2 p;
 float spacing,radius;
 if(lens(p,spacing,radius)){
 vec2 uv=(p-vec2(0.,radius*.18))/(4.65*radius)+.5;
 vec2 eyeUv=vUv*vec2(2.,4.)-vec2(.5,1.75);
 float gate=texture(cutout,vec2(eyeUv.x,1.-eyeUv.y)).a;
 vec4 pigment=texture(staticHeart,uv);
 color=mix(color,pigment.rgb,gate*opacity*pigment.a);
 color+=(src.a-color)*texture(animation,uv).rgb*gate*opacity;
 }
 color+=(src.a-color)*texture(shimmer,parts).rgb*range;
 pixel=vec4(color,src.a);
 }`,
		}),
	});
	const painted = graph.blend({ background: base, foreground: eyes });
	const cheek = graph.stage({
		vertex: faceSurfaceVertex,
		geometry: assets.mask,
		depthClear: "transparent-replace",
		inputs: { base: painted, surface: -2, paint: -12 },
		uniforms: { canvas: [width, height], range },
		source: layerShader({
			body: `uniform vec2 canvas;uniform float range;
 uniform sampler2D base,paint;
 void main(){
 vec4 src=texture(base,gl_FragCoord.xy/canvas);
 vec4 art=texture(paint,vec2(vUv.x,1.-vUv.y));
 pixel=vec4(src.rgb*(1.-art.a*range)+art.rgb*range,src.a);
 }`,
		}),
	});
	return graph.blend({ background: painted, foreground: cheek });
}

export function vampireLook({
	graph,
	assets,
	width,
	height,
	values,
	base,
	smoke,
}: LookDraw & { base: number }) {
	if (!assets.fit) throw new Error("Missing fitted face paint.");
	const eye = graph.stage({
		inputs: { surface: -3, paint: -12 },
		uniforms: { canvas: [width, height] },
		source: layerShader({
			body: `
 uniform vec2 canvas;
 uniform sampler2D paint;
 ${lensCoordinates}
 void main(){
 vec2 p;
 float spacing,radius;
 pixel=vec4(0.);
 if(!lens(p,spacing,radius))return;
 vec2 uv=p/(spacing*vec2(2.,1.74))+.5;
 if(all(lessThanEqual(abs(uv-.5),vec2(.5))))pixel=texture(paint,uv);
 }`,
		}),
	});
	const lit = graph.stage({
		source: fragment({ bytes: assets.files[6] }),
		inputs: { u_dst: base, u_src: eye },
		uniforms: { u_color: values[0] ?? 0, u_opacity: 1 },
	});
	const mark = graph.stage({
		vertex: fittedLayerVertex,
		geometry: assets.fit,
		depthClear: "transparent-replace",
		inputs: { surface: -4, base: lit, paint: -13 },
		uniforms: { strength: values[1] ?? 1 },
		source: layerShader({
			body: `
 uniform sampler2D base,paint;
 uniform float strength;
 in vec2 screenUV;
 void main(){
 vec4 src=texture(base,screenUV),ink=texture(paint,vUv);
 pixel=vec4(src.rgb*(1.+strength*(ink.rgb-ink.a)),src.a);
 }`,
		}),
	});
	const makeup = graph.blend({ background: lit, foreground: mark });
	const aspect = width / height;
	return graph.stage({
		inputs: { base: makeup, matte: -5, smoke: -6, flight: -7 },
		clock: smoke,
		uniforms: {
			scale: [Math.min(1, (aspect * 16) / 9), -Math.min(1, 9 / (16 * aspect))],
		},
		source: layerShader({
			body: `
 uniform sampler2D base,smoke,flight,matte;
 uniform vec2 scale;
 void main(){
 vec2 uv=(vUv-.5)*scale+.5;
 vec4 src=texture(base,vUv),bat=texture(flight,uv);
 vec2 maskUV=vec2(vUv.x,1.-vUv.y);
 vec2 smokeUV=(maskUV-qClock.xy)*qClock.zw+.5;
 vec4 haze=texture(smoke,smokeUV);
 vec3 color=src.rgb;
 if(qClock.z>0.&&all(lessThan(abs(smokeUV-.5),vec2(.5))))color+=(src.rgb*2.*haze.a*(1.-haze.a)*(1.-haze.a))*(1.-texture(matte,maskUV).r);

 pixel=vec4(color*(1.-bat.a)+bat.rgb*src.a,src.a);
 }`,
		}),
	});
}

export function smokePlacement({
	sample,
	width,
	height,
}: {
	sample: FacePropSample | null;
	width: number;
	height: number;
}) {
	if (!sample || sample.points.length < 106) return [0, 0, 0, 0];
	const { points, fitted } = sample;
	const chin = points[16];
	const yaw =
		sample.yaw ??
		Math.asin(Math.max(-1, Math.min(1, -(fitted?.basis?.[3] ?? 0))));
	const cheek = points[yaw < 0 ? 12 : 20],
		weight = Math.abs(yaw) * 2;
	const x = (chin.x + weight * (cheek.x - chin.x)) / width;
	const y = (chin.y + weight * (cheek.y - chin.y)) / height;
	const vertical =
		(26 / 14) * Math.hypot(chin.x - points[46].x, chin.y - points[46].y);
	const horizontal = Math.hypot(
		points[1].x - points[31].x,
		points[1].y - points[31].y
	);
	const size = (Math.max(vertical, horizontal) * 2) / (0.263 * height);
	if (!(size > 0)) return [0, 0, 0, 0];
	const pitch =
		sample.pitch === undefined
			? (fitted?.basis?.[7] ?? 0) * 0.5
			: Math.sin(sample.pitch);
	return [
		x,
		y - (0.2 + 0.7 * pitch) * size * 0.5,
		width / (height * 0.5625 * size),
		1 / size,
	];
}
