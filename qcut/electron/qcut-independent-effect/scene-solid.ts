import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { lumiPhase } from "./lumi-material.js";
import { tween } from "./scene-clock.js";
import { sceneSide } from "./scene-surface.js";
import { compositeLastLayer } from "./source-composite.js";
import { SCENE_SOLID_PRESETS } from "./scene-solid-presets.js";

export type SceneSolidKind = (typeof SCENE_SOLID_PRESETS)[number]["kind"];
export function isSceneSolid(kind: string): kind is SceneSolidKind {
	return SCENE_SOLID_PRESETS.some((p) => p.kind === kind);
}
const focalLength = Math.fround(2.0013144);
export function cubeRotation({ ms }: { ms: number }) {
	const axis = Math.min(2, Math.floor(ms / 1000));
	const localMs = ms - axis * 1000;
	const t =
		tween({ ms: localMs, start: 50, span: 450 }) -
		tween({ ms: localMs, start: 500, span: 450 });
	const k = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
	// The scene interpolates quaternion components, then reads them back as YXZ Euler angles.
	const q = Math.sin(Math.PI / 8) * k;
	const w = 1 + (Math.cos(Math.PI / 8) - 1) * k;
	const angle =
		axis === 0 ? Math.asin(2 * q * w) : Math.atan2(2 * q * w, 1 - 2 * q * q);
	return [Math.cos(angle), Math.sin(angle), axis, 20];
}
export function dollyPose({
	ms,
	previousMs = ms,
}: {
	ms: number;
	previousMs?: number;
}) {
	// Pending tweens are primed in descending delay order, 40 µs apart.
	const pending = ms <= 10;
	const riseAt = (at: number) =>
		Math.sin(Math.PI * 0.5 * Math.min(1, at / 1500));
	const rise = riseAt(pending ? 2.16 : ms);
	const turn = pending ? riseAt(2.24) : rise;
	const spin =
		1 - Math.cos(Math.PI * 0.5 * tween({ ms, start: 1500, span: 1500 }));
	const entry = Math.sin(
		Math.PI * 0.5 * Math.min(1, (pending ? 2.28 : ms) / 800)
	);
	const smooth = ({ at, span }: { at: number; span: number }) =>
		0.5 - 0.5 * Math.cos(Math.PI * tween({ ms, start: at, span }));
	const a = smooth({ at: 800, span: 700 }),
		b = smooth({ at: 1500, span: 700 }),
		c = smooth({ at: 2200, span: 800 });
	const x = 3 * (a - 2 * b + c),
		y = -5 + 5 * entry + x + 15 * (1 - rise),
		z = 15 + 13 * entry - 20 * a + 12 * c;
	// At the camera handoff the completed tween looks at the previous focus.
	const focusTime = pending
		? 2.2
		: ms >= 800 && ms <= 810
			? previousMs <= 10
				? 2.2
				: previousMs
			: ms;
	const offset = 15 * (rise - riseAt(focusTime));
	const target = y + offset,
		planar = Math.hypot(x, z);
	const dist = Math.hypot(x, target, z),
		yaw = Math.PI * (turn + spin) - Math.atan2(x, z);
	return [
		Math.cos(yaw),
		Math.sin(yaw),
		0,
		dist - (offset * target) / dist,
		planar / dist,
		target / dist,
		0,
		((offset * planar) / dist) * focalLength,
	];
}
function faces() {
	const points = new Float32Array(24 * 4);
	const indices = new Uint16Array(36);
	for (let i = 0; i < 6; i++) {
		const j = i * 4;
		for (let k = 0; k < 4; k++)
			points.set([1 - (k & 1), k >> 1, i, 0], (j + k) * 4);
		indices.set([j, j + 2, j + 1, j + 2, j + 3, j + 1], i * 6);
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
	};
}
export function boxMatrix({
	pose,
	dolly,
}: {
	pose: readonly number[];
	dolly: boolean;
}) {
	const [c, s, axis, d, cosPitch = 1, sinPitch = 0, x = 0, y = 0] = pose;
	const f = focalLength;
	if (dolly || axis === 1)
		return [
			c * f,
			0,
			s * f,
			x,
			sinPitch * s * f,
			cosPitch * f,
			-sinPitch * c * f,
			y,
			cosPitch * s,
			-sinPitch,
			-cosPitch * c,
			d,
		];
	if (axis === 0) return [f, 0, 0, 0, 0, c * f, -s * f, 0, 0, -s, -c, d];
	return [c * f, -s * f, 0, 0, s * f, c * f, 0, 0, 0, 0, -1, d];
}
const solidVertex = `#version 410 core
layout(location=0) in vec2 uv;
layout(location=1) in vec2 side;
uniform vec4 qPose[3];
uniform float radius;
out vec2 vUv;
void main(){
 int face=int(side.x);
 float dir=face%2==0?1.:-1.;
 vec2 p=uv*2.-1.;
 vec3 v=face<2?vec3(dir*5.,p.y*5.,-dir*p.x*radius)
  :face<4?vec3(p.x*5.,dir*5.,-dir*p.y*radius)
  :vec3(dir*p.x*5.,p.y*5.,dir*radius);
 vec4 pos=vec4(v,1.);
 float w=dot(qPose[2],pos);
 gl_Position=vec4(dot(qPose[0],pos),dot(qPose[1],pos),1.00001991*w-.20000199,w);
 vUv=uv;
}`;
const solidFragment = `#version 410 core
in vec2 vUv;
uniform sampler2D frame;
out vec4 pixel;
void main(){
 pixel=texture(frame,vUv);
}`;
export function openSceneSolid(
	session: LayerSession & { kind: SceneSolidKind }
) {
	const graph = layerGraph(session);
	const { kind, values } = session;
	const dolly = kind === "flip-dolly";
	graph.stage({
		source: solidFragment,
		vertex: solidVertex,
		geometry: faces(),
		depthClear: dolly ? "black" : "transparent",
		inputs: { frame: 0 },
		uniforms: { radius: dolly ? 0.0005 : 5 },
		width: sceneSide,
		height: sceneSide,
		samples: [
			{
				name: "qPose",
				width: 4,
				count: 3,
				sample: ({ seconds }) => {
					const ms = lumiPhase({ seconds, speed: values[0] ?? 0.5 }) * 3000;
					const pose = dolly
						? dollyPose({
								ms,
								previousMs:
									lumiPhase({
										seconds: Math.max(0, seconds - 1 / session.frameRate),
										speed: values[0] ?? 0.5,
									}) * 3000,
							})
						: cubeRotation({ ms });
					return boxMatrix({ pose, dolly });
				},
			},
		],
	});
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
