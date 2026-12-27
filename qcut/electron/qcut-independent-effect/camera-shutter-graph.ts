import { shutterMotion, shutterTaps } from "./camera-shutter-planes.js";
import type { FlashControls } from "./camera-flash-motion.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

const planeRows = 3 * shutterTaps;

// The native camera accumulates nonnegative colors on a half-float target.
// Drop 13 mantissa bits after each draw before resolving to the byte surface.
function shutterSource({ bytes }: { bytes: Buffer }) {
	const mirror = fragment({ bytes }).split("void main")[0];
	if (!mirror.includes("texture2Dmirror"))
		throw new Error("Missing mirrored shutter sampler.");
	return (
		mirror +
		`
uniform vec3 qPlanes[${planeRows}];
void main(){
 vec3 position=vec3(vUv-.5,1.);
 vec4 sum=vec4(0.);
 for(int i=0;i<${planeRows};i+=3){
   vec3 h=vec3(dot(qPlanes[i],position),dot(qPlanes[i+1],position),dot(qPlanes[i+2],position));
   if(h.z<=0. || any(greaterThan(abs(h.xy),vec2(h.z*1.5))))continue;
   sum = uintBitsToFloat(floatBitsToUint(sum+texture2Dmirror(_MainTex,h.xy/h.z+.5)) & uvec4(0xffffe000u));
 }
 pixel=sum*u_opacity;
}`
	);
}
export function cameraShutterGraph(
	options: FlashControls & { stages: readonly Buffer[] }
) {
	const { width, height, stages } = options;
	if (stages.length !== 7) throw new Error("Incomplete shutter material.");
	const [plane, horizontal, vertical, lens, light, warp, fade] = stages;
	const { vw, vh, at: motion } = shutterMotion(options);
	const graph = layerGraph({ width, height });
	let layer = graph.stage({
		source: shutterSource({ bytes: plane }),
		inputs: { _MainTex: 0 },
		uniforms: { u_opacity: 1 / shutterTaps },
		samples: [
			{
				name: "qPlanes",
				width: 3,
				count: planeRows,
				sample: (f) => motion(f).planes,
			},
		],
	});
	for (const bytes of [horizontal, vertical]) {
		layer = graph.stage({
			source: fragment({ bytes, replace: { blurSize: "qClock.x" } }),
			uniforms: { inputWidth: Math.trunc(vw), inputHeight: Math.trunc(vh) },
			inputs: { inputImageTexture: layer },
			clock: (f) => [motion(f).soft],
		});
	}
	const bokeh = graph.stage({
		source: fragment({
			bytes: lens,
			replace: { blurSize: "qClock.x", mysize: "qClock.y" },
		}).replace(/varying float lastR;/, "\n#define lastR qClock.z\n"),
		inputs: { inputImageTexture: layer },
		uniforms: {
			iResolution: [vw * 0.5, vh * 0.5],
			ins: 0,
			BRIGHT_SPOT_TRESHOLD: 0,
		},
		clock: (f) => [motion(f).bokeh, motion(f).samples, motion(f).radius],
	});
	const exposed = graph.stage({
		source: fragment({ bytes: light, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: bokeh },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1, use_linear_light: 0 },
		clock: (f) => [motion(f).exposure],
	});
	const distorted = graph.stage({
		source: fragment({ bytes: warp, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_tex: exposed },
		uniforms: {},
		clock: (f) => [motion(f).warp],
	});
	graph.stage({
		source: fragment({ bytes: fade, replace: { u_black: "qClock.x" } }),
		inputs: { u_base: distorted },
		uniforms: {},
		clock: (f) => [motion(f).black],
	});
	compositeLastLayer({ graph });
	return graph;
}
