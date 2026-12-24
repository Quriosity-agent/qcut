import { cameraPlaneClock } from "./layer-camera-plane.js";
import type { layerAnimation } from "./layer-animation.js";
import { flightLens } from "./layer-flight-camera.js";
import { fragment } from "./seek-graph.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";

export interface ReboundTime {
	time: number;
	release: number;
}
export function reboundCamera({
	read,
	graph,
	bytes,
	width,
	height,
	at,
}: {
	read: ReturnType<typeof layerAnimation>;
	graph: LayerGraph;
	bytes: Buffer;
	width: number;
	height: number;
	at: (frame: FrameTime) => ReboundTime;
}) {
	const { aspect, depth } = flightLens({ width, height });
	const sample = ({ key, axis = 0 }: { key: string; axis?: number }) =>
		read({ name: `AE_Transform_130-trs#${key}#vector`, axis });
	const x = sample({ key: "position" }),
		y = sample({ key: "position", axis: 1 }),
		pitch = sample({ key: "orientation" }),
		yaw = sample({ key: "orientation", axis: 1 });
	const sx = sample({ key: "scale" }),
		sy = sample({ key: "scale", axis: 1 }),
		parent = sample({ key: "p0_scale" });
	const opacity = read({ name: "AE_Transform_134-trs#opacity#number" });
	function pose(frame: FrameTime) {
		// Both the parent and child transforms apply the closing envelope.
		const t = at(frame),
			r = t.release * t.release;
		const [xx, , yx, yy, zx, zy] = cameraPlaneClock({
			aspect,
			depth,
			view: {
				dx: 0,
				dy: 0,
				scale: 1,
				pitch: r === 1 ? pitch(t) : 0,
				yaw: r === 1 ? yaw(t) : 0,
				roll: 0,
			},
		});
		const scale = 1 + (parent(t) / 100 - 1) * r;
		const ax = 1 + (sx(t) / 100 - 1) * r,
			ay = 1 + (sy(t) / 100 - 1) * r;
		const dx = (50 + (x(t) - 100) * r) / 540,
			dy = -(3 + (y(t) - 53) * r) / 960;
		const anchor = 55 / 540;
		// The offset anchor follows the child. Its perspective term is independent of the XY-only parent zoom.
		const a = depth * scale * xx * ax,
			b = depth * scale * yx * ax,
			w = depth * zx * ax;
		return [
			a,
			b,
			w,
			0,
			0,
			depth * scale * yy * ay,
			depth * zy * ay,
			0,
			dx * depth * scale - anchor * a,
			dy * depth * scale - anchor * b,
			depth - anchor * w,
			0,
		];
	}
	return ({ layer, edge = false }: { layer: number; edge?: boolean }) =>
		graph.stage({
			vertex: `#version 410 core
uniform vec4 qPose[3];
out vec2 vUv;
void main(){
 vec2 p=vec2(1-(gl_VertexID&1),gl_VertexID>>1)*2.-1.;
 p*=10.; vUv=.5+p*.5;
 vec3 pos=qPose[0].xyz*p.x+qPose[1].xyz*p.y+qPose[2].xyz;
 gl_Position=vec4(pos.xy,1.00020002*pos.z-.200020002,pos.z);
}`,
			source: fragment({ bytes, replace: { alpha: "qClock.x" } }),
			inputs: { inputTex: layer },
			uniforms: { mirrorEdge: 1 },
			clock: (f) => [edge ? opacity(at(f)) * 0.01 : 1],
			samples: [{ name: "qPose", width: 4, count: 3, sample: pose }],
		});
}
