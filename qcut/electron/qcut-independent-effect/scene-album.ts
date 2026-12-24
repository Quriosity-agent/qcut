import { sliceFrame, sliceFaces, stripFrame } from "./scene-album-layout.js";
import { lumiPhase } from "./lumi-material.js";
import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { inlineMaterial } from "./scene-inline.js";
import { sceneFaces, sceneSide } from "./scene-surface.js";
import { cardCamera, cardFrame, cardVertex } from "./scene-card-camera.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { SCENE_ALBUM_PRESETS } from "./scene-album-presets.js";

export type SceneAlbumKind = (typeof SCENE_ALBUM_PRESETS)[number]["kind"];
export function isSceneAlbum(kind: string): kind is SceneAlbumKind {
	return SCENE_ALBUM_PRESETS.some((p) => p.kind === kind);
}
const slots = Array.from({ length: 10 }, (_, i) => "photo" + i);
const gallery = cardCamera({
	z: 20,
	focal: Math.fround(1 / Math.tan((54.4 * Math.PI) / 360)),
});
function stairPose(i: number) {
	const a = (Math.PI * i) / 9;
	return {
		x: 20 - Math.sin(a) * (i < 6 ? 20 : 14),
		y: 14 * Math.cos(a),
		z: -20 + (40 * i) / 9,
		yaw: i < 6 ? (Math.PI * (i - 5)) / 10 : 0,
	};
}
function zigzagPose(i: number) {
	const side = i & 1 ? 1 : -1;
	return { x: 4 * side, y: 0, z: 8 - 4 * i, yaw: (-side * Math.PI * 25) / 180 };
}
function deck({
	ms,
	speed,
	stair,
}: {
	ms: number;
	speed: number;
	stair: boolean;
}) {
	const span = stair ? 1000 : 500,
		cycle = Math.floor(ms / span),
		local = ms - cycle * span - (stair ? 50 : 0);
	const pose = stair ? stairPose : zigzagPose;
	const cards = slots.map((_, i) => {
		const from = pose((i + cycle) % 10),
			to = pose((i + cycle + 1) % 10);
		const elapsed = local > 10 ? local : cycle ? 0 : 2 + (90 + i) * 0.04;
		const t =
			(0.5 -
				0.5 * Math.cos(Math.PI * Math.min(1, elapsed / (stair ? 800 : 400)))) **
			(stair ? 1 / (0.5 + speed) : 1);
		const lerp = (key: keyof typeof from) =>
			from[key] + (to[key] - from[key]) * t;
		return {
			x: lerp("x"),
			y: lerp("y"),
			z: lerp("z"),
			yaw: lerp("yaw"),
			light: i,
		};
	});
	return cardFrame({ camera: gallery, cards });
}
function spiral({ ms }: { ms: number }) {
	const delta = (ms <= 10 ? 2 : ms) / 15000;
	const cards = Array.from({ length: 30 }, (_, i) => {
		const t = Math.max(0, i / 29 - delta),
			radius = 7.5 - 6.5 * t,
			a = t * 6 * Math.PI;
		const h = radius * Math.sin(a),
			d = 15 - 30 * t,
			z = (h + d) * Math.SQRT1_2 - 5;
		return {
			x: radius * Math.cos(a),
			y: (h - d) * Math.SQRT1_2,
			z,
			size: 3,
			light: i % 10,
			alpha: Math.min(1, Math.max(0, (z + 10) / 5)),
		};
	});
	return cardFrame({ camera: cardCamera(), cards });
}
const fitPhoto = `#version 410 core
in vec2 vUv;
uniform sampler2D photo;
uniform vec2 scale;
out vec4 pixel;
void main(){
 vec2 uv=(vUv-.5)*scale+.5;
 if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))) pixel=vec4(0.,0.,0.,.5);
 else{
  uv.y=1.-uv.y;
  // The photo sampler wraps across both edges even inside the letterbox.
  vec2 w=max(vec2(0.),.5-min(uv,1.-uv)*vec2(textureSize(photo,0)));
  vec2 opposite=1.-step(vec2(.5),uv);
  vec4 color=texture(photo,uv);
  if(w.x>0.)color=mix(color,texture(photo,vec2(opposite.x,uv.y)),w.x);
  if(w.y>0.){
   vec4 edge=texture(photo,vec2(uv.x,opposite.y));
   if(w.x>0.)edge=mix(edge,texture(photo,opposite),w.x);
   color=mix(color,edge,w.y);
  }
  pixel=color;
 }
}`;
const photos = `flat in vec2 style;
uniform sampler2D ${slots.join(",")};
vec4 shot(vec2 uv){
 ${slots
		.slice(0, -1)
		.map((slot, i) => `if(style.x==${i}.) return texture(${slot},uv);`)
		.join("\n")}
 return texture(photo9,uv);
}`;
const backdrop = cardCamera({ z: 1024, focal: 2048 })({ size: 1, alpha: -1 });

const plainPanel = `#version 410 core
in vec2 vUv;
uniform sampler2D uMap;
out vec4 pixel;
void main(){pixel=texture(uMap,vUv);}`;
function albumShader({ kind, text }: { kind: SceneAlbumKind; text: string }) {
	const simple = kind === "slice-album" || kind === "strip-album";
	const material = simple
		? plainPanel
		: inlineMaterial({
				text,
				replace: kind === "zigzag-album" ? {} : { uOpacity: "style.y" },
			}).source;
	const panels = material
		.replace(/uniform\s+sampler2D\s+uMap\s*;/, photos)
		.replace(/texture(?:2D)?\s*\(\s*uMap\s*,/g, "shot(")
		.replace("void main()", "void paintPanel()");
	if (
		!panels.includes(photos) ||
		!panels.includes("void paintPanel()") ||
		panels.includes("uMap")
	)
		throw new Error("Invalid album sampler.");
	// The background must survive the same SRC_ALPHA blend as the photo meshes.
	return (
		panels +
		`
uniform sampler2D backdrop;
void main(){
 if(style.y>=0.){paintPanel();return;}
 vec4 base=texture(backdrop,vUv);
 float alpha=sqrt(base.a);
 pixel=alpha>0.?vec4(base.rgb/alpha,alpha):vec4(0.);
}`
	);
}
function timeline({ kind, speed }: { kind: SceneAlbumKind; speed: number }) {
	switch (kind) {
		case "strip-album":
			return { count: 100, period: 6, pose: stripFrame };
		case "slice-album":
			return { count: 21, period: 5, pose: sliceFrame };
		case "spiral-album":
			return { count: 30, period: 5, pose: spiral };
		default: {
			const stair = kind === "stair-album";
			return {
				count: 10,
				period: stair ? 10 : 5,
				pose: ({ ms }: { ms: number }) => deck({ ms, speed, stair }),
			};
		}
	}
}
export function albumGraph(
	session: Pick<LayerSession, "width" | "height" | "values"> & {
		kind: SceneAlbumKind;
		text: string;
	}
) {
	const graph = layerGraph(session);
	const { kind, width, height } = session;
	const speed = session.values[0] ?? 0.5;
	const { count, period, pose } = timeline({ kind, speed });
	const scale = [Math.max(1, width / height), Math.max(1, height / width)];
	const inputs: Record<string, number> = {};
	for (const [i, name] of slots.entries()) {
		inputs[name] = graph.stage({
			source: fitPhoto,
			inputs: { photo: -1 - i },
			uniforms: { scale },
		});
	}
	const uniforms: Record<string, number> = {};
	if (kind === "stair-album") uniforms.uCornerRadius = 0.1;
	if (kind === "zigzag-album") uniforms.uCornerRadiusRatio = 0.1;
	graph.stage({
		source: albumShader(session),
		vertex: cardVertex({ count: count + 1 }),
		geometry:
			kind === "slice-album" ? sliceFaces() : sceneFaces({ count: count + 1 }),
		depthClear: "transparent",
		width: sceneSide,
		height: sceneSide,
		inputs: { ...inputs, backdrop: 0 },
		uniforms,
		samples: [
			{
				name: "qCards",
				width: 4,
				count: (count + 1) * 3,
				sample: ({ seconds }) => {
					const ms = lumiPhase({ seconds, speed, period }) * period * 1000;
					return [...backdrop, ...pose({ ms })];
				},
			},
		],
	});
	compositeLastLayer({ graph });
	return graph;
}
export function openSceneAlbum(
	session: LayerSession & { kind: SceneAlbumKind }
) {
	return openLayerSession({
		...session,
		graph: albumGraph({
			...session,
			text: materialStages(session)[0].toString("utf8"),
		}),
	});
}
