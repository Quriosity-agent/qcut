import { layerShader, type LayerGraph } from "./layer-composition.js";
import type { projectFaceProps } from "./face-prop-transform.js";

export interface Magnifier {
	scale: number;
	shift: readonly [number, number];
}
export function drawMagnifier({
	graph,
	inputs,
	planes,
	lens,
}: {
	graph: LayerGraph;
	inputs: Record<string, number>;
	planes: () => ReturnType<typeof projectFaceProps>;
	lens: Magnifier;
}) {
	const identity = Array<number>(9).fill(0);
	// The two camera-facing quads are rasterized before the lens resamples the canvas.
	function billboard({ index }: { index: number }) {
		return graph.stage({
			source: layerShader({
				body: `
uniform sampler2D plate;
uniform vec3 plane[3];
void main(){
 vec3 p=vec3(2.*vUv-1.,1.);
 float w=dot(plane[2],p);
 pixel=vec4(0.);
 if(w<=0.)return;
 vec2 uv=vec2(dot(plane[0],p),dot(plane[1],p))/w;
 if(any(greaterThan(abs(uv),vec2(1.))))return;
 vec4 c=texture(plate,.5+vec2(.5,-.5)*uv);
 pixel=c*c.a;
}`,
			}),
			inputs: { plate: inputs["tex" + index] },
			uniforms: {},
			samples: [
				{
					name: "plane",
					width: 3,
					count: 3,
					sample: () => planes()[index]?.rows ?? identity,
				},
			],
		});
	}
	const mask = billboard({ index: 0 }),
		ring = billboard({ index: 1 });
	return graph.stage({
		source: layerShader({
			body: `
uniform sampler2D original,mask,ring;
void main(){
 vec4 base=texture(original,vUv);
 vec2 uv=(vUv-.5-qClock.xy)/qClock.z+.5;
 float alpha=dot(texture(mask,uv).rgb,vec3(.299,.587,.114));
 vec3 zoom=texture(original,uv).rgb;
 vec3 plate=roundEven(255.*mix(base.rgb,zoom,alpha))/255.;
 vec4 rim=texture(ring,uv);
 pixel=vec4(rim.rgb+plate*(1.-rim.a),base.a);
}`,
		}),
		inputs: { original: inputs.baseImage, mask, ring },
		uniforms: {},
		clock: () => [...lens.shift, lens.scale],
	});
}
