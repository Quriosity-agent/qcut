import { orbitLens } from "./layer-orbit.js";
import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { sourceOverStage } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { projectionLayers } from "./layer-projection.js";
import { materialStages, fragment } from "./seek-graph.js";
import { LAYER_TUNNEL_PRESETS } from "./layer-tunnel-presets.js";

export type TunnelKind = (typeof LAYER_TUNNEL_PRESETS)[number]["kind"];
export function isTunnel(kind: string): kind is TunnelKind {
	return LAYER_TUNNEL_PRESETS.some((p) => p.kind === kind);
}

export function cylinder() {
	const n = 75;
	const points = new Float32Array((n + 1) * (n + 1) * 4);
	const indices = new Uint16Array(n * n * 6);
	for (let j = 0; j <= n; j++) {
		for (let i = 0; i <= n; i++) {
			const u = i / n,
				k = j * (n + 1) + i;
			const rad = u * Math.PI * 2;
			points.set([Math.cos(rad), (j * 2) / n - 1, Math.sin(rad), u], 4 * k);
			if (i < n && j < n)
				indices.set(
					[k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2],
					(j * n + i) * 6
				);
		}
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
	};
}
export function tunnelLens({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	const angle = 50 + Math.max(0, aspect - 1) * 10;
	const fovX =
		aspect < 1
			? (Math.atan(Math.tan((angle * Math.PI) / 360) * aspect) * 360) / Math.PI
			: angle;
	const { rayScale } = orbitLens({ width, height, fovX });
	return { fx: Math.fround(1 / rayScale[0]), fy: Math.fround(1 / rayScale[1]) };
}
const round = Math.fround;
function halfTurn({ angle }: { angle: number }) {
	const radians = round((round(angle) * Math.PI) / 360);
	return { s: round(Math.sin(radians)), c: round(Math.cos(radians)) };
}
const pitch = halfTurn({ angle: 75.5 });
export function tunnelMatrix({
	fx,
	fy,
	angle,
}: {
	fx: number;
	fy: number;
	angle: number;
}) {
	// Preserve the two axis rotations through quaternion multiplication before scaling the cylinder.
	const yaw = halfTurn({ angle });
	const x = round(pitch.s * yaw.c),
		y = round(pitch.c * yaw.s),
		z = round(pitch.s * yaw.s),
		w = round(pitch.c * yaw.c);
	const product = (a: number, b: number) => round(2 * a * b);
	const xx = product(x, x),
		yy = product(y, y),
		zz = product(z, z);
	const xy = product(x, y),
		xz = product(x, z),
		yz = product(y, z),
		wx = product(w, x),
		wy = product(w, y),
		wz = product(w, z);
	return [
		fx * round(1 - round(yy + zz)),
		fx * round(10 * round(xy - wz)),
		fx * round(xz + wy),
		0,
		fy * round(xy + wz),
		fy * round(10 * round(1 - round(xx + zz))),
		fy * round(yz - wx),
		-fy * round(1.4),
		round(wy - xz),
		-round(10 * round(yz + wx)),
		-round(1 - round(xx + yy)),
		9.1,
	];
}
export function cylinderMaterial({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes, replace: { yyy: "qClock.x" } });
	const lookup = "texture2D(u_mask, v_uv)";
	if (
		!source.includes(lookup) ||
		!source.includes("void main()") ||
		!source.includes("#define yyy (qClock.x)")
	)
		throw new Error("Invalid tunnel material.");
	const shader = source
		.replace(lookup, "texture(u_mask,vec2(vUv.x,1.-vUv.y))")
		.replace("void main()", "void wrapCylinder()");
	return shader + "\nvoid main(){wrapCylinder();pixel.rgb*=pixel.a;}";
}
const cylinderVertex = `#version 410 core
layout(location=0) in vec2 xy;
layout(location=1) in vec2 zu;
uniform vec4 pose[3];
out vec2 vUv;
void main(){
 vec4 point=vec4(xy,zu.x,1.);
 float depth=dot(pose[2],point);
 gl_Position=vec4(dot(pose[0],point),dot(pose[1],point),depth*1.000002-.002,depth);
 vUv=vec2(zu.y,xy.y*.5+.5);
}`;
export function tunnelGraph({
	width,
	height,
	stages,
	values,
	animation,
}: {
	width: number;
	height: number;
	stages: readonly Buffer[];
	values: LayerSession["values"];
	animation?: Buffer | null;
}) {
	const graph = layerGraph({ width, height });
	const [, turn, background, vertical] = values;
	const track = layerAnimation({ animation });
	const roll = track({ name: "Lumi3DShape_28-effect0#Rotate_y#number" });
	const slide = track({ name: "Lumi3DShape_28-effect0#ppp#number" });
	const lens = tunnelLens({ width, height });
	const layer = graph.stage({
		source: cylinderMaterial({ bytes: stages[0] }),
		vertex: cylinderVertex,
		geometry: cylinder(),
		inputs: { u_inputTexture: 0, u_mask: -1 },
		uniforms: {
			u_uvScale: [1, 1],
			ySize: vertical === undefined ? 1 : 0.5 + 1.5 * vertical,
			u_uvWrapMode: 1,
			u_maskChannel: 3,
		},
		clock: (f) => [slide(f) / 1080],
		samples: [
			{
				name: "pose",
				width: 4,
				count: 3,
				sample: (f) =>
					tunnelMatrix({
						...lens,
						angle: roll(f) * (turn === undefined ? 1 : turn * 2),
					}),
			},
		],
	});
	const project = projectionLayers({ graph, width, height, bytes: stages[1] });
	const shadow = project({
		layer: -2,
		base: layer,
		pose: {
			scaleX: 1,
			opacity:
				background === undefined
					? 0.75
					: Math.min(1, background * 1.3334 * 0.75),
		},
	});
	graph.stage(sourceOverStage({ layer: shadow }));
	return graph;
}
export function openTunnel(session: LayerSession & { kind: TunnelKind }) {
	const graph = tunnelGraph({
		...session,
		stages: materialStages(session),
		animation: session.data.animation,
	});
	return openLayerSession({
		...session,
		graph,
		timing: { duration: 30, speed: session.values[0] },
		premultiply: "*",
	});
}
