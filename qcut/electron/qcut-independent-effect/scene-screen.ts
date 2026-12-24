import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { sceneGrid, sceneQuad, sceneSide } from "./scene-surface.js";
import { tween } from "./scene-clock.js";
import { compositeLastLayer } from "./source-composite.js";
import { materialStages } from "./seek-graph.js";
import {
	adaptLumiFragment,
	lumiPhase,
	lumiTween,
	lumiUniforms,
} from "./lumi-material.js";
import { SCENE_SCREEN_PRESETS } from "./scene-screen-presets.js";

export type SceneScreenKind = (typeof SCENE_SCREEN_PRESETS)[number]["kind"];
export function isSceneScreen(kind: string): kind is SceneScreenKind {
	return SCENE_SCREEN_PRESETS.some((p) => p.kind === kind);
}

function sineEase(args: Parameters<typeof tween>[0]) {
	return 0.5 - 0.5 * Math.cos(Math.PI * tween(args));
}
export function splitMotion({
	phase,
	horizontal,
}: {
	phase: number;
	horizontal: boolean;
}) {
	const ms = phase * 1200;
	const offset = horizontal
		? 1.5 *
			(sineEase({ ms, start: 50, span: 550 }) -
				sineEase({ ms, start: 600, span: 550 }))
		: 2.5 * Math.sin(Math.PI * sineEase({ ms, start: 50, span: 1100 }));
	// Translation is rounded to float before the camera matrix is applied.
	return Math.fround(2.0013144) * Math.fround(2.5 + offset);
}
function splitPlanes({ horizontal }: { horizontal: boolean }) {
	const vertices = new Float32Array(32);
	for (let i = 0; i < 8; i++) {
		const a = 1 - (i & 1),
			b = (i >> 1) & 1;
		vertices.set([a, b, i < 4 ? -1 : 1, 0], i * 4);
	}
	const indices = new Uint16Array([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
	return {
		vertex: `#version 410 core
layout(location=0) in vec2 uv;
layout(location=1) in vec2 signXY;
uniform vec4 qClock;
out vec2 vUv;
void main(){
 vec2 axis=${horizontal ? "vec2(1.,0.)" : "vec2(0.,1.)"};
 vec2 factor=1.-axis*.5;
 vec2 center=signXY.x*axis;
 vUv=uv*factor+.25*(axis+center);
 gl_Position=vec4((uv-.5)*factor*10.*2.0013144+center*qClock.x,0.,10.);
}`,
		source: `#version 410 core
uniform sampler2D frame;
in vec2 vUv;
out vec4 pixel;
void main(){pixel=texture(frame,vUv);}`,
		geometry: {
			points: Buffer.from(vertices.buffer),
			indices: Buffer.from(indices.buffer),
		},
		inputs: { frame: 0 },
		uniforms: {},
	};
}

export function screenFragment({
	kind,
	text,
}: {
	kind: SceneScreenKind;
	text: string;
}) {
	const source = adaptLumiFragment({ text });
	const entry = /void\s+main\s*\(\s*\)\s*\{/;
	const declaration = /uniform\s+float\s+progress\s*;/;
	if (!entry.test(source) || !declaration.test(source))
		throw new Error("Missing scene clock or entry point.");
	const resolve =
		kind === "shock-jitter"
			? "qcutPixel.a=1.;"
			: kind === "noisy-signal"
				? "qcutPixel=qcutPixel*qcutPixel.a+vec4(0.,0.,0.,1.-qcutPixel.a);"
				: "";
	return (
		source
			.replace(declaration, "uniform vec4 qClock;")
			.replace(entry, "void renderEffect(){float progress=qClock.x;") +
		"\nvoid main(){renderEffect();" +
		resolve +
		"}"
	);
}

export function openSceneScreen(
	session: LayerSession & { kind: SceneScreenKind }
) {
	const graph = layerGraph(session);
	const { kind, values } = session;
	const speed = values[0] ?? 0.5;
	const horizontal = kind === "split-sideways";
	if (horizontal || kind === "split-upright") {
		graph.stage({
			...splitPlanes({ horizontal }),
			width: sceneSide,
			height: sceneSide,
			clock: ({ seconds }) => [
				splitMotion({ phase: lumiPhase({ seconds, speed }), horizontal }),
			],
		});
	} else {
		const [bytes, description] = materialStages(session);
		const retro = kind === "retro-static",
			shock = kind === "shock-jitter";
		const input = kind === "noisy-signal" ? "u_inputTex" : "tDiffuse";
		const clock = shock ? "delayed" : retro ? "linear" : "preroll";
		graph.stage({
			...(retro ? sceneGrid() : { vertex: sceneQuad }),
			source: screenFragment({ kind, text: bytes.toString("utf8") }),
			width: sceneSide,
			height: sceneSide,
			inputs: { [input]: 0 },
			uniforms: lumiUniforms({ text: description.toString("utf8") }),
			sourceAlpha: retro,
			clock: ({ seconds }) => {
				const phase = lumiPhase({ seconds, speed, wideRange: shock });
				return [lumiTween({ phase, clock }).progress];
			},
		});
	}
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
