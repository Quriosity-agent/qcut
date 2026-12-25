import { layerShader, type LayerGraph } from "./layer-composition.js";
import { type Size } from "./multi-three-projection.js";

export function cardBackground({
	graph,
	canvas,
	layer,
}: {
	graph: LayerGraph;
	canvas: Size;
	layer: number;
}) {
	const { width, height } = canvas;
	const half = { width: Math.floor(width / 2), height: Math.floor(height / 2) };
	const distance =
		0.07 * Math.max(Math.min(width, height), Math.max(width, height) / 2);
	let image = graph.stage({
		...half,
		source: layerShader({
			body: `
 uniform sampler2D sourceImage;
 void main(){pixel=texture(sourceImage,vUv);}`,
		}),
		inputs: { sourceImage: layer },
		uniforms: {},
	});
	for (const horizontal of [true, false]) {
		image = graph.stage({
			...half,
			source: layerShader({
				body: `
 uniform sampler2D sourceImage;
 uniform vec2 stride;
 void main(){
 vec4 color=vec4(0);
 float weights=0.;
 for(int j=-29;j<=29;j++){
 float t=float(j)/29.7;
 float w=exp(-3.125*t*t);
 vec4 sampleColor=texture(sourceImage,vUv+t*stride);
 color+=w*vec4(pow(sampleColor.rgb,vec3(2.2)),sampleColor.a);
 weights+=w;
 }
 color/=weights;
 pixel=vec4(pow(color.rgb,vec3(1./2.2)),color.a);
 }`,
			}),
			inputs: { sourceImage: image },
			uniforms: {
				stride: horizontal ? [distance / width, 0] : [0, distance / height],
			},
		});
	}
	return graph.stage({
		...canvas,
		inputs: { blurred: image },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D blurred;
 void main(){
 vec4 color=texture(blurred,vUv);
 pixel=vec4(color.rgb*exp2(-5.5/2.2),color.a);
 }`,
		}),
	});
}
export function softenRotation({
	graph,
	canvas,
	layer,
}: {
	graph: LayerGraph;
	canvas: Size;
	layer: number;
}) {
	const antialiased = graph.stage({
		...canvas,
		inputs: { image: layer },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D image;
 float brightness(vec2 uv){
 return sqrt(dot(texture(image,uv).rgb,vec3(.299,.587,.114)));
 }
 vec2 endPoint(vec2 base,vec2 direction,float midpoint,float threshold){
 float lengthPx=1.;
 float contrast=0.;
 for(int k=0;k<7;k++){
 contrast=brightness(base+direction*lengthPx)-midpoint;
 if(abs(contrast)>=threshold)break;
 lengthPx+=k==0?1.5:k<5?2.:k==5?4.:8.;
 }
 return vec2(lengthPx,contrast);
 }
 void main(){
 vec2 texel=1./vec2(textureSize(image,0));
 vec2 dx=vec2(texel.x,0),dy=vec2(0,texel.y);
 float c=brightness(vUv),n=brightness(vUv-dy),s=brightness(vUv+dy);
 float e=brightness(vUv+dx),w=brightness(vUv-dx);
 float hi=max(c,max(max(n,s),max(e,w)));
 float lo=min(c,min(min(n,s),min(e,w)));
 if(hi-lo<max(.0312,hi*.125)){pixel=texture(image,vUv);return;}
 float nw=brightness(vUv-dx-dy),ne=brightness(vUv+dx-dy);
 float sw=brightness(vUv-dx+dy),se=brightness(vUv+dx+dy);
 float alongX=abs(nw+sw-2.*w)+2.*abs(n+s-2.*c)+abs(ne+se-2.*e);
 float alongY=abs(nw+ne-2.*n)+2.*abs(e+w-2.*c)+abs(sw+se-2.*s);
 bool horizontal=alongX>=alongY;
 vec2 tangent=horizontal?dx:dy;
 vec2 normal=horizontal?dy:dx;
 float a=horizontal?n:w,b=horizontal?s:e;
 bool negative=abs(c-a)>=abs(c-b);
 float average=.5*(c+(negative?a:b));
 float limit=abs(c-average)*.5;
 if(negative)normal=-normal;
 vec2 origin=vUv+.5*normal;
 vec2 left=endPoint(origin,-tangent,average,limit);
 vec2 right=endPoint(origin,tangent,average,limit);
 vec2 nearSide=left.x<right.x?left:right;
 float reach=nearSide.y*(c-average)<0.?.5-nearSide.x/(left.x+right.x):0.;
 float mean=(2.*(n+s+e+w)+nw+ne+sw+se)/12.;
 float subpixel=smoothstep(0.,hi-lo,abs(c-mean));
 pixel=texture(image,vUv+normal*max(reach,.75*subpixel*subpixel));
 }`,
		}),
	});
	return graph.stage({
		...canvas,
		inputs: { image: antialiased },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D image;
 void main(){
 vec2 stepX=vec2(1.032/float(textureSize(image,0).x),0.);
 pixel=.68*texture(image,vUv)+.16*(texture(image,vUv-stepX)+texture(image,vUv+stepX));
 }`,
		}),
	});
}
