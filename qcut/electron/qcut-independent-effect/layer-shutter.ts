import type { layerAnimation } from "./layer-animation.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
function sweptPose({ bytes, span }: { bytes: Buffer; span: 0.5 | 1.75 }) {
	const source = fragment({ bytes })
		.replaceAll(/u_rotationFloatVector\[([0-5])\]/g, "pose($1.).w")
		.replaceAll(/u_positionVec2Vector\[([0-5])\]/g, "pose($1.).xy")
		.replaceAll(/u_scaleVec2Vector\[([0-5])\]/g, "pose($1.).zz")
		.replaceAll(/u_pivotVec2Vector\[([0-5])\]/g, "vec2(0.)")
		.replace(
			"void main()",
			`vec4 pose(float i){return mix(qExtra,qClock,.75+i*${span}/5.);}\nvoid main()`
		);
	if (
		!source.includes("pose(5.).xy") ||
		!source.includes("pose(5.).zz") ||
		!source.includes("pose(5.).w")
	)
		throw new Error("Invalid motion shutter material.");
	return source;
}
export function motionShutter({
	graph,
	screen,
	track,
	id,
	span,
	bytes,
}: {
	graph: LayerGraph;
	screen: number[];
	track: ReturnType<typeof layerAnimation>;
	id: number;
	span: 0.5 | 1.75;
	bytes: Buffer;
}) {
	const clock = ["", "ae_pre_"].flatMap((prefix) => {
		const key = "LumiMotionBlur2D_" + id + "-effect0#" + prefix;
		return [
			"position#vector",
			"position#vector",
			"scale_x#number",
			"rotate#number",
		].map((suffix, i) => track({ name: key + suffix, axis: i === 1 ? 1 : 0 }));
	});
	return graph.stage({
		source: sweptPose({ bytes, span }),
		inputs: { u_inputImageTexture: 0 },
		uniforms: {
			u_skipSample: 0,
			u_ScreenParams: screen,
			u_minSamples: 12,
			u_maxSamples: 24,
			u_dither: 1,
			u_mirrorEdge: 1,
		},
		clock: (f) =>
			clock.map((channel, index) => channel(f) - (index % 4 < 2 ? 0.5 : 0)),
	});
}
