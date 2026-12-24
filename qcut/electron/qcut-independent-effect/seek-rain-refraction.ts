import { layerShader, type LayerGraph } from "./layer-composition.js";
import { topDownQuad } from "./source-composite.js";

// Accumulate as float32. Computing angle and radius from the step index moves
// some probes across the drop boundary when the compiler unrolls the loop.
export function rainSpiral() {
	const steps: number[][] = [];
	let angle = 0;
	let radius = 0;
	for (let step = 0; step < 39; step++) {
		angle = Math.fround(angle + Math.fround(0.157));
		radius = Math.fround(radius + Math.fround(0.00250000017695129));
		steps.push([angle, radius]);
	}
	return steps;
}
const dropSteps = rainSpiral()
	.map(([angle, radius]) => "vec2(" + angle + "," + radius + ")")
	.join(",");

// The UNORM mask can never drop by more than half below a starting value <= 0.5.
// In that case the search always returns its final offset.
const refraction = layerShader({
	body: `
uniform sampler2D _MainTex, inputTexture;
uniform vec4 u_ScreenParams;
uniform float sizeIntensity;
const vec2 spiral[39]=vec2[39](${dropSteps});
vec2 foldEdge(vec2 p){
 vec2 a=abs(p);
 return mix(a,2.-a,greaterThan(a,vec2(1.)));
}
float heightAt(vec2 uv){
 return texture(_MainTex,uv).r;
}
vec2 refractedRay(vec2 uv, vec2 canvas, vec2 origin){
 vec2 grid=canvas/(min(canvas.x,canvas.y)*(1./720.));
 vec2 radius=6./grid;
 vec2 dx=vec2(radius.x,0.),dy=vec2(0.,radius.y);
 vec2 g=vec2(heightAt(uv-dx)-heightAt(uv+dx),heightAt(uv-dy)-heightAt(uv+dy));
 float depth=sqrt(1.-clamp(dot(g,g),0.,1.));
 float edge=abs(g.x+g.y);
 float n=fma(g.y,g.y,g.x*g.x);
 n=fma(depth,depth,n);
 return fma(g,vec2(inversesqrt(fma(edge,edge,n))),origin);
}
vec2 traceDrop(vec2 uv,float value){
 vec2 delta=vec2(0.);
 for(int i=value<=.5?38:0;i<39;i++){
  vec2 probe=spiral[i];
  delta=vec2(cos(probe.x),sin(probe.x))*probe.y;
  if(heightAt(uv+delta)-value<-.5)break;
 }
 return delta;
}
void main(){
 vec2 size=u_ScreenParams.xy;
 float scale=max(size.x,size.y)*(1./720.);
 vec2 center=fma(vUv,size,-.5*size)/(720.*scale*sizeIntensity)+.5;
 vec2 uv=foldEdge(vec2(center.x,1.-center.y));
 float value=heightAt(uv);
 if(value==0.){pixel=vec4(0.);return;}
 vec2 ray=refractedRay(uv,size,16.*traceDrop(uv,value));
 vec2 p=foldEdge(vUv+.25*ray*value);
 pixel=texture(inputTexture,vec2(p.x,1.-p.y))*value;
}
`,
});

function topDownImage({ graph, layer }: { graph: LayerGraph; layer: number }) {
	// A second UV inversion is not reversible in float32. Match the input row
	// order before bilinear sampling at the refracted coordinate.
	if (layer) {
		graph.passes[layer - 1].vertex = topDownQuad;
		return layer;
	}
	return graph.stage({
		source: layerShader({
			body: `
   uniform sampler2D original;
   void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    p.y=textureSize(original,0).y-1-p.y;
    pixel=texelFetch(original,p,0);
   }`,
		}),
		inputs: { original: 0 },
		uniforms: {},
	});
}

export function refractDrops({
	graph,
	layer,
	size,
	screen,
}: {
	graph: LayerGraph;
	layer: number;
	size: number;
	screen: number[];
}) {
	return graph.stage({
		source: refraction,
		inputs: { _MainTex: -2, inputTexture: topDownImage({ graph, layer }) },
		uniforms: { sizeIntensity: 1 + 0.5 * size, u_ScreenParams: screen },
	});
}
