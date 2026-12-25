import {
	collapseAtlas,
	collapseGeometry,
	collapseVertex,
} from "./collapse-geometry.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { type LayerSession, layerElapsed } from "./layer-session.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { boundedFxaa } from "./layer-fxaa.js";
import { materialGlsl, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function collapseLighting({ bytes }: { bytes: Buffer }) {
	const source = materialGlsl({ bytes })
		.replace(/\bvarying\b/g, "in")
		// Wrapping in top-down space keeps faces with y=0 on the top row.
		.replace(
			"_p1 = fract(_p1);",
			"_p1 = vec2(fract(_p1.x), 1. - fract(1. - _p1.y));"
		)
		.replaceAll("u_DirLightsDirection[0]", "vec3(0,0,-1)")
		.replaceAll("u_DirLightsColor[0]", "vec3(1)")
		.replaceAll("u_DirLightsIntensity[0]", "3.3")
		.replaceAll("u_PointLightsPosition[0]", "vec3(0,0,-1.5)")
		.replaceAll("u_PointLightsPosition[1]", "vec3(0,0,-1.)")
		.replace(/u_PointLightsColor\[[01]\]/g, "vec3(1)")
		.replaceAll("u_PointLightsIntensity[0]", "2.")
		.replaceAll("u_PointLightsIntensity[1]", "qClock.z")
		.replaceAll("u_PointLightsAttenRangeInv[0]", "qClock.y")
		.replaceAll("u_PointLightsAttenRangeInv[1]", "(1./15.)")
		.replace("* _1802;", "* (gl_FrontFacing ? _1802 : vec4(1.));")
		.replace("vec4(u_pbrBlend)", "vec4(gl_FrontFacing?u_pbrBlend:1.)");
	return `#version 410 core
uniform vec4 qClock;
out vec4 pixel;
#define texture2D texture
${source}`;
}

// An untouched manager runs both clocks at 1x. Its speed slider maps the
// mesh to 0–2x but maps the lights and opening overlay to 0–1x.
export function collapseTime({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	return {
		frame: (layerElapsed({ seconds, speed: (speed ?? 0.5) * 2 }) % 3) * 30,
		time: layerElapsed({ seconds, speed: speed ?? 1 }) % 3,
	};
}
export async function openCollapse({ ...session }: LayerSession) {
	const {
		width,
		height,
		signal,
		data,
		values: [speed, intensity = 0.5],
	} = session;
	const [lighting, fxaa, model, pose, normals] = materialStages(session);
	const { positions, geometry } = collapseGeometry({ model });
	const read = layerAnimation({ animation: data.animation });
	const range = read({
		name: "LumiVATPBRDouble_32-effect0#pointLight0Range#number",
	});
	const strength = read({
		name: "LumiVATPBRDouble_32-effect0#pointLight1Intensity#number",
	});
	const opacity = read({ name: "LumiLayer_44-trs-blend#opacity#number" });
	const graph = layerGraph({ width, height });
	const fragments = graph.stage({
		vertex: collapseVertex,
		source: collapseLighting({ bytes: lighting }),
		inputs: { u_inputTex: 0, pose: -1, normals: -2, positions: -3 },
		uniforms: {
			u_enableDirectionalLight: 1,
			u_enablePointLight0: 1,
			u_enablePointLight1: 1,
			u_enablePBR: 1,
			u_wrapMode: 1,
			aspect: width / height,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_baseColor: [1, 1, 1],
			u_ambientOcclusion: 1,
			u_scaleUV: [1, 1],
			u_pbrBlend: intensity * 2,
		},
		geometry,
		depthClear: "transparent-msaa4",
		clock: (f) => [
			collapseTime({ seconds: f.seconds, speed }).frame,
			1 / range(f),
			strength(f),
		],
	});
	const smoothed = graph.stage({
		source: boundedFxaa({ bytes: fxaa }),
		inputs: { inputImageTexture: fragments },
		uniforms: { FBS: [width, height] },
	});
	graph.blend({
		background: smoothed,
		foreground: 0,
		opacity: (f) => opacity(f) / 100,
	});
	compositeLastLayer({ graph });
	return openFrameWorker({
		file: await lumiBinary(),
		width,
		height,
		signal,
		material: {
			textures: [
				{ name: "pose", width: 768, height: 1024 },
				{ name: "normals", width: 768, height: 1024 },
				{ name: "positions", width: 384, height: positions.length / (384 * 4) },
			],
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
		},
		pixels: [
			collapseAtlas({ bytes: pose }),
			collapseAtlas({ bytes: normals }),
			positions,
			...graph.geometry,
		],
		prepare: async ({ seconds, duration }) => [
			graph.timing({
				seconds,
				duration,
				time: collapseTime({ seconds, speed }).time,
			}),
		],
	});
}
