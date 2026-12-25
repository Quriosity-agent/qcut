import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";

export function windowTracks({ animation }: { animation?: Buffer | null }) {
	const channel = layerAnimation({ animation });
	const scales = [482, 483, 484, 485].map((id) =>
		channel({ name: "LumiAnimSeqLayout_" + id + "-effect0#scale#number" })
	);
	const x = channel({
		name: "LumiAnimSeqLayout_484-effect0#offsetGlobalX#number",
	});
	const y = channel({
		name: "LumiAnimSeqLayout_484-effect0#offsetGlobalY#number",
	});
	return (frame: Pick<FrameTime, "time">) => [
		...scales.map((scale) => scale(frame)),
		x(frame),
		y(frame),
	];
}

// The four opaque square mattes combine by union. The final pass places the
// masked premultiplied source over itself, preserving opaque pixels exactly.
const windowSource = layerShader({
	body: `
uniform sampler2D original;
uniform vec2 fit;
bool inside(vec2 offset,float size){
 if(size<.0001)return false;
 vec2 p=((vUv-offset)-.5)/size;
 p=p*fit+.5;
 return all(greaterThanEqual(p,vec2(0.))) && all(lessThanEqual(p,vec2(1.)));
}
void main(){
 vec4 base=texture(original,vUv);
 bool covered=inside(vec2(-.2,-.15),qClock.x) ||
    inside(vec2(-.15,.2),qClock.y) ||
    inside(qExtra.xy,qClock.z) ||
    inside(vec2(.17,.26),qClock.w);
 pixel=covered ? base+base*(1.-base.a) : base;
}`,
});
export function openStackedWindows(session: LayerSession) {
	const {
		width,
		height,
		values: [speed],
		data,
	} = session;
	const graph = layerGraph({ width, height });
	graph.stage({
		source: windowSource,
		inputs: { original: 0 },
		uniforms: {
			fit: [Math.max(1, width / height), Math.max(1, height / width)],
		},
		clock: windowTracks(data),
	});
	return openLayerSession({ ...session, graph, timing: { speed } });
}
