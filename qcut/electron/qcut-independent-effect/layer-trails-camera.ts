import { flightLens } from "./layer-flight-camera.js";
import { fragment } from "./seek-graph.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import type { layerAnimation } from "./layer-animation.js";

interface CameraInputs {
	width: number;
	height: number;
	graph: LayerGraph;
	bytes: Buffer;
	read: ReturnType<typeof layerAnimation>;
	intensity: number;
	at: (frame: FrameTime) => { time: number; release: number };
}

export function trailsCamera({
	width,
	height,
	graph,
	bytes,
	read,
	intensity,
	at,
}: CameraInputs) {
	const { aspect, depth } = flightLens({ width, height });
	const planeOffset = 1 / 960;
	const parentX = read({ name: "ADBE_Position_6_6" }),
		parentY = read({ name: "ADBE_Position_6_6", axis: 1 });
	const moveX = 1 + intensity / 540,
		moveY = 1 + intensity / 960;
	const source = fragment({ bytes, replace: { alpha: "qExtra.w" } });
	return ({ index }: { index: 0 | 1 | 2 }) => {
		const base = index === 0;
		const level = 9 - index,
			channel = 15 - index * 4;
		const x = read({ name: `ADBE_Position_${level}_${channel}` }),
			y = read({ name: `ADBE_Position_${level}_${channel}`, axis: 1 });
		const scale = read({ name: `ADBE_Scale_${level}_${channel + 1}` });
		const rotate = read({ name: `ADBE_Rotate_Z_${level}_${channel + 2}` });
		const alpha = read({
			name: base
				? "ADBE_Opacity_10_18"
				: `ADBE_Opacity_${level}_${channel + 3}`,
		});
		// The rear card is inset in the exported scene even when the motion slider is zero.
		const zoom = base ? 1.0166711 : 1;
		return graph.stage({
			source,
			inputs: { inputTex: 0 },
			uniforms: { mirrorEdge: 1 },
			vertex: `#version 410 core
uniform vec4 qClock,qExtra;
out vec2 vUv;
void main(){
 vec2 p=(vec2(1-(gl_VertexID&1),gl_VertexID>>1)*2.-1.)*10.;
 vUv=.5+p*.5;
 gl_Position=vec4(mat2(qClock)*p+qExtra.xy,0.,qExtra.z);
}`,
			clock(f) {
				const t = at(f),
					r = t.release;
				const k = (1 + (scale(t) / 100 - 1) * r * intensity) * zoom;
				const theta = (rotate(t) * intensity * r * Math.PI) / 180;
				const c = Math.cos(theta) * k,
					s = Math.sin(theta) * k;
				const px = x(t) * moveX,
					py = y(t) * moveY;
				const dx = base
					? (px - 540) * r * zoom
					: -10 + (px + parentX(t) * moveX - 580) * r;
				const dy = base
					? (py - 960) * r * zoom
					: -10 + (py + parentY(t) * moveY - 1000) * r;
				// Only the middle card has an offset anchor. Rotation happens after aspect correction.
				const offset = index === 1 ? 80 / 960 : 0;
				return [
					c * depth,
					-s * aspect * depth,
					(s / aspect) * depth,
					c * depth,
					(dx / 540 - (offset * s) / aspect) * depth,
					(-dy / 960 - offset * c) * depth,
					depth * zoom + planeOffset,
					Math.max(0, Math.min(1, 1 + (alpha(t) / 100 - 1) * r)),
				];
			},
		});
	};
}
