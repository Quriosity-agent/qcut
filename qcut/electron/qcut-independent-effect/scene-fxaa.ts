import { layerShader, type LayerGraph } from "./layer-composition.js";

// The perspective scene filters green gradients in texture space. The negative
// search visits the first unit step twice and only unresolved ends get the tail.
export function sceneFxaa({
	graph,
	source,
	width,
	height,
	underlay,
}: {
	graph: LayerGraph;
	source: number;
	width: number;
	height: number;
	underlay?: number;
}) {
	return graph.stage({
		inputs: {
			scene: source,
			...(underlay === undefined ? {} : { original: underlay }),
		},
		uniforms: { screenParams: [width, height, 1 + 1 / width, 1 + 1 / height] },
		source: layerShader({
			body: `
uniform sampler2D scene;
uniform vec4 screenParams;
float green(vec2 p){return texture(scene,p).g;}
float second(float a,float b,float c){return abs(fma(-2.,b,a+c));}
vec2 findEnd(vec2 uv,vec2 move,float average,float stopAt,bool back){
 vec2 point=uv+move;
 float change=green(point)-average;
 for(int i=back?0:1;i<10;i++){
  if(abs(change)>=stopAt)break;
  point+=move*(i==0?1.:i==1?1.5:i==9?4.:2.);
  change=green(point)-average;
 }
 if(abs(change)<stopAt)point+=move*8.;
 return vec2(dot(point-uv,sign(move)), change);
}
void filterScene(){
 pixel=texture(scene,vUv);
 vec2 delta=screenParams.zw-1.;
 vec2 dx=vec2(delta.x,0.),dy=vec2(0.,delta.y);
 float c=pixel.g,n=green(vUv+dy),s=green(vUv-dy),e=green(vUv+dx),w=green(vUv-dx);
 float high=max(c,max(max(n,s),max(e,w)));
 float span=high-min(c,min(min(n,s),min(e,w)));
 if(span<max(.0312,.063*high))return;
 float ne=green(vUv+delta),nw=green(vUv+vec2(-delta.x,delta.y));
 float se=green(vUv+vec2(delta.x,-delta.y)),sw=green(vUv-delta);
 float mean=fma(2.,n+e+s+w,ne+nw+se+sw);
 float sub=smoothstep(0.,1.,abs(fma(mean,1./12.,-c))/span);
 float h=2.*second(n,c,s)+second(ne,e,se)+second(nw,w,sw);
 float v=2.*second(e,c,w)+second(ne,n,nw)+second(se,s,sw);
 bool horizontal=h>=v;
 vec2 along=horizontal?dx:dy,across=horizontal?dy:dx;
 vec2 edge=horizontal?vec2(n,s):vec2(e,w);
 bool reverse=abs(c-edge.x)<abs(c-edge.y);
 if(reverse)across=-across;
 float other=reverse?edge.y:edge.x;
 float center=(other+c)*.5,threshold=abs(other-c)*.25;
 vec2 middle=vUv+across*.5;
 vec2 a=findEnd(middle,along,center,threshold,false);
 vec2 b=findEnd(middle,-along,center,threshold,true);
 vec2 nearEnd=a.x<=b.x?a:b;
 float offset=(nearEnd.y>=0.)==(c>=center)?0.:.5-nearEnd.x/(a.x+b.x);
 pixel=texture(scene,vUv+across*max(sub*sub,offset));
}
${
	underlay === undefined
		? "void main(){filterScene();}"
		: `uniform sampler2D original;
void main(){
 filterScene();
 if(pixel.a==1.)return;
 pixel=roundEven(pixel*255.)/255.;
 pixel+=(1.-pixel.a)*texture(original,vUv);
}`
}`,
		}),
	});
}
