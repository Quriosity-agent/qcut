import { hostTimestamp } from "./effect-clock.js";
import {
	type FrameTime,
	type LayerGraph,
	layerShader,
} from "./layer-composition.js";
import { jitterMotion } from "./layer-handheld.js";

const shutter = layerShader({
	body: `
uniform sampler2D image;
uniform vec2 span;
vec4 integrate(vec2 start,vec2 end){
 float steps=clamp(ceil(length(end-start)*.1),1.,8.);
 vec4 sum=vec4(0.);
 for(int i=0;i<8;i++){
   if(float(i)>=steps)break;
   vec2 delta=mix(start,end,float(i)/steps);
   vec2 uv=(vUv*span+delta)/span;
   sum+=texture(image,abs(mod(uv+1.,2.)-1.));
 }
 return vec4(sum.rgb,steps);
}
void main(){
 vec4 a=integrate(qClock.xy,qClock.zw),b=integrate(qClock.zw,qExtra.xy);
 pixel=vec4((a.rgb+b.rgb)/(a.a+b.a),1.);
}`,
});

export function shakeOffsets({
	seconds,
	amplitude,
	frequency,
	width,
	height,
}: {
	seconds: number;
	amplitude: number;
	frequency: number;
	width: number;
	height: number;
}) {
	const scale = 1080 / Math.min(width, height);
	const common = {
		width: width * scale,
		height: height * scale,
		frequency,
		amplitude,
		shutter: true,
	};
	return [-1, 0, 1].flatMap((key) =>
		jitterMotion({ ...common, seconds: seconds + key / 60 })
	);
}

export function shakeBlur({
	graph,
	layer,
	width,
	height,
	frequency,
	amplitude,
}: {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	frequency: number;
	amplitude: (frame: FrameTime) => number;
}) {
	const scale = 1080 / Math.min(width, height);
	return graph.stage({
		source: shutter,
		inputs: { image: layer },
		uniforms: { span: [width * scale, height * scale] },
		clock: (f) =>
			shakeOffsets({
				width,
				height,
				seconds: hostTimestamp(f),
				amplitude: amplitude(f),
				frequency,
			}),
	});
}
