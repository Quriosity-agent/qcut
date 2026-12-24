import { gaussianPass } from "./layer-blur.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";

import type { CardPlan } from "./layer-cards.js";
function lens({ material }: { material: Buffer }) {
	const functions = `
uniform float aspect,depth,intensity,zUnits;
uniform vec3 axes,origin;
uniform vec4 bend;
vec3 rotation(float angle){
 return origin+angle*axes+max(0.,angle-bend.w)*bend.xyz;
}
mat4 view(float tap){
float w=.75+intensity*tap/5.;
vec4 pose=mix(qExtra,qClock,w);
vec3 angles=radians(mix(rotation(qExtra.w),rotation(qClock.w),w))*vec3(1.,-1.,-1.);
vec3 c=cos(angles),s=sin(angles);
mat3 R=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x)*
 mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*
 mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);
 vec3 pivot=vec3((pose.x-.5)*2.*aspect,(pose.y-.5)*2.,-depth-2.*pose.z*zUnits);
 return mat4(vec4(R[0]*aspect,0.),vec4(R[1],0.),vec4(R[2],0.),vec4(pivot,1.));
}
#define project mat4(aspect/depth,0.,0.,0.,0.,1./depth,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)
`;
	const result = fragment({ bytes: material })
		.replace(/uniform mat4 u_mvMat([0-5]);/g, "\n#define u_mvMat$1 view($1.)\n")
		.replace(/uniform mat4 u_pMat([0-5]);/g, "\n#define u_pMat$1 project\n")
		.replace("#define u_mvMat0", functions + "#define u_mvMat0");
	for (let i = 0; i < 6; i++) {
		if (
			!result.includes("#define u_mvMat" + i + " view(") ||
			!result.includes("#define u_pMat" + i + " project")
		)
			throw new Error("Invalid motion blur camera material.");
	}
	return result;
}
interface Card {
	id: number;
	channel: "rotation_x" | "direction_x" | "direction_y";
	axes: number[];
	origin?: number[];
	bend?: number[];
}
function project({
	graph,
	session,
	stages: [motion],
}: Omit<CardPlan, "screen">) {
	const track = layerAnimation(session);
	const source = lens({ material: motion });
	const aspect = session.width / session.height;
	const depth = aspect / Math.tan((Math.fround(39.6) * Math.PI) / 360);
	return ({
		id,
		channel,
		axes,
		origin = [0, 0, 0],
		bend = [0, 0, 0, 0],
	}: Card) => {
		// The exported previous pose is a separate track, independent of playback order.
		const clock = ["", "ae_pre_"].flatMap((prefix) => {
			const base = "LumiMotionBlur3D_" + id + "-effect0#" + prefix;
			return [
				...[0, 1, 2].map((axis) =>
					track({ name: base + "position#vector", axis })
				),
				track({ name: base + channel + "#number" }),
			];
		});
		return graph.stage({
			source,
			inputs: { u_inputTex: 0 },
			uniforms: {
				aspect,
				depth,
				zUnits: id === 35 ? 1 : aspect,
				intensity: id === 35 ? 0.8 : 0.5,
				axes,
				origin,
				bend,
				u_skipSample: 0,
				u_mirrorEdge: 0,
				u_samples: 24,
				u_dither: 1,
				u_alpha: 1,
			},
			clock: (f) => clock.map((c) => c(f)),
		});
	};
}
export function openingCards({ graph, session, stages }: CardPlan) {
	const [, x, y] = stages;
	const foreground = project({ graph, session, stages })({
		id: 35,
		channel: "direction_y",
		axes: [0, 1, 0],
	});
	const background = gaussianPass({
		graph,
		width: session.width,
		height: session.height,
		layer: 0,
		x,
		y,
		strength: 10,
		maximum: 10,
	});
	graph.blend({ foreground, background });
	return { speed: session.values[0], duration: 3 - 0.00001 };
}
// The three angle tracks share the same easing. Reconstruct them from X to fit
// current and previous poses in eight floats. Card 937 changes slopes at 45°.
const cascade: Card[] = [
	{ id: 373, channel: "rotation_x", axes: [1, 14 / 13, 1] },
	{
		id: 937,
		channel: "rotation_x",
		axes: [1, 54 / 45, 7 / 45],
		bend: [0, 14 / 21 - 54 / 45, 35 / 21 - 7 / 45, 45],
	},
	{ id: 935, channel: "rotation_x", axes: [1, 9, -0.5], origin: [0, 360, 0] },
	{ id: 931, channel: "direction_x", axes: [1, 1, 0.4] },
	{ id: 936, channel: "direction_x", axes: [1, 1, 0.4] },
	{ id: 932, channel: "rotation_x", axes: [1, -1.5, -2 / 3] },
];
export function cascadeCards({ graph, session, stages }: CardPlan) {
	const shoot = project({ graph, session, stages });
	let background = 0;
	for (const card of cascade) {
		const foreground = shoot(card);
		background = background
			? graph.blend({ background, foreground })
			: foreground;
	}
	return { speed: session.values[0], duration: 3 };
}
