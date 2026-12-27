import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { orbitLens } from "./layer-orbit.js";

interface View {
	scale: number;
	scaleY?: number;
	dx: number;
	dy: number;
	pitch: number;
	yaw: number;
	roll: number;
}
export function cameraPlaneClock({
	aspect,
	depth,
	view: { dx, dy, scale, scaleY = scale, pitch, yaw, roll },
}: {
	aspect: number;
	depth: number;
	view: View;
}) {
	// The layer rotates about X, then negative Y and Z in the camera basis.
	const unit = Math.PI / 180;
	const x = pitch * unit,
		y = -yaw * unit,
		z = -roll * unit;
	const cx = Math.cos(x),
		sx = Math.sin(x),
		cy = Math.cos(y),
		sy = Math.sin(y),
		cz = Math.cos(z),
		sz = Math.sin(z);
	return [
		cy * cz * scale,
		(-cy * sz * scaleY) / aspect,
		(cx * sz + sx * sy * cz) * scale * aspect,
		(cx * cz - sx * sy * sz) * scaleY,
		(-(sx * sz - cx * sy * cz) * scale * aspect) / depth,
		(-(sx * cz + cx * sy * sz) * scaleY) / depth,
		dx,
		dy,
	];
}
export function cameraPlane({
	graph,
	width,
	height,
	layer,
	mirrorEdge = true,
	doubleExtent = false,
	fovX,
	bytes,
	view,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	mirrorEdge?: boolean;
	doubleExtent?: boolean;
	fovX?: number;
	bytes: Buffer;
	view: (frame: FrameTime) => View;
}) {
	const { aspect, depth } = orbitLens({ width, height, fovX });
	return graph.stage({
		vertex: `#version 410 core
uniform vec4 qClock,qExtra;
uniform float nearFactor;
out vec2 vUv;
void main(){
 vec2 p=vec2(1-(gl_VertexID&1),gl_VertexID>>1)*2.-1.;
 // Tighten the transparent quad to preserve UV precision at the coverage boundary.
 p*=${mirrorEdge ? "10." : "2."};vUv=.5+p*${doubleExtent ? ".25" : ".5"};
 float w=1.+dot(p,qExtra.xy);
 gl_Position=vec4(dot(p,qClock.xy)+qExtra.z,dot(p,qClock.zw)+qExtra.w,1.00020002*w-nearFactor,w);
}`,
		source: fragment({ bytes }),
		inputs: { inputTex: layer },
		uniforms: {
			alpha: 1,
			...(doubleExtent
				? { u_ScreenParams: screenParams({ width, height }) }
				: {}),
			mirrorEdge: Number(mirrorEdge),
			nearFactor: 0.200020002 / depth,
		},
		clock: (f) => cameraPlaneClock({ aspect, depth, view: view(f) }),
	});
}
