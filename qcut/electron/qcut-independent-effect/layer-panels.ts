import { colorQuad } from "./layer-color-quad.js";
import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { LAYER_PANELS_PRESETS } from "./layer-panels-presets.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type PanelKind = (typeof LAYER_PANELS_PRESETS)[number]["kind"];
export function isLayerPanels(kind: string): kind is PanelKind {
	return LAYER_PANELS_PRESETS.some((p) => p.kind === kind);
}

interface PanelPlan {
	width: number;
	height: number;
	materials: readonly Buffer[];
	animation?: Buffer | null;
	values: LayerSession["values"];
}
interface Composition extends PanelPlan {
	graph: LayerGraph;
	screen: number[];
}

interface Projection {
	graph: LayerGraph;
	material: Buffer;
	aspect: number;
	focal: number;
}
interface Plane {
	source?: number;
	background?: number;
	mask?: number;
	scale: number;
	scaleY?: number;
	clock: (frame: FrameTime) => readonly number[];
}

// Use the material's ray-plane intersection even on static tiles. Its raster coverage
// resolves shared edges differently from splitting vUv at 0.5 on odd canvases.
function camera({ graph, material, aspect, focal }: Projection) {
	const source = fragment({ bytes: material })
		.replace(
			"uniform mat4 u_mvMat;",
			`
 uniform float aspect, depth;
 uniform vec2 planeScale;
 mat4 view(){
 vec3 c=cos(qExtra.xyz),s=sin(qExtra.xyz);
 mat3 R=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x)*
 mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*
 mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);
 vec3 pivot=qClock.xyz-vec3(0.,0.,depth);
 return mat4(vec4(R[0]*planeScale.x*aspect,0.),vec4(R[1]*planeScale.y,0.),vec4(R[2],0.),vec4(pivot,1.));
 }
 #define u_mvMat view()
 `
		)
		.replace(
			"uniform mat4 u_pMat;",
			`
 #define u_pMat mat4(aspect/depth,0.,0.,0.,0.,1./depth,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)
 `
		);
	if (!source.includes("#define u_mvMat") || !source.includes("#define u_pMat"))
		throw new Error("Invalid panel camera material.");
	return ({
		source: layer = 0,
		background = 0,
		mask = 0,
		scale,
		scaleY = scale,
		clock,
	}: Plane) =>
		graph.stage({
			source,
			inputs: {
				u_sourceTexture: layer,
				u_baseTexure: background,
				...(mask ? { u_maskTexture: mask } : {}),
			},
			uniforms: {
				aspect,
				depth: aspect / focal,
				planeScale: [scale, scaleY],
				u_alpha: 1,
				u_layerType: 0,
				u_mirrorEdge: 0,
				u_hasTrs: 1,
				u_hasSourceTexture: 1,
				u_hasBlend: Number(background !== 0),
				u_hasBaseTexture: Number(background !== 0),
				u_hasMatte: Number(mask !== 0),
				u_enableMatte: Number(mask !== 0),
				u_matteMode: 0,
			},
			clock,
		});
}

const defaultFocal = Math.tan((19.8 * Math.PI) / 180);

function triptych({
	graph,
	width,
	height,
	materials,
	values,
	screen,
}: Composition) {
	const [brilliance, map, adjust, material] = materials;
	const aspect = width / height;
	const draw = camera({ graph, material, aspect, focal: defaultFocal });
	const place = ({
		x,
		y,
		...layer
	}: Omit<Plane, "clock"> & { x: number; y: number }) =>
		draw({ ...layer, clock: () => [x * aspect, y, 0] });
	// Overscan sits behind both lower panels and remains visible through transparent footage.
	const left = place({ scale: 0.505, x: -0.505, y: -0.495 });
	const right = place({
		scale: 0.505,
		x: 0.505 - 1 / 640,
		y: -0.495,
		background: left,
	});
	const solid = graph.stage({
		source: layerShader({ body: "void main(){pixel=vec4(1.);}" }),
		inputs: {},
		uniforms: {},
		width: 1,
		height: 1,
	});
	const whole = place({ scale: 1, scaleY: 0.5, x: 0, y: 0.5, source: solid });
	const top = place({ scale: 1, x: 0, y: 0.5, background: right, mask: whole });
	const quarter = place({ scale: 0.5, x: 0.5, y: -0.5, source: solid });
	const pair = place({
		scale: 0.5,
		x: 0.5,
		y: -0.5,
		background: top,
		mask: quarter,
	});
	const layout = place({ scale: 0.5, x: -0.5, y: -0.5, background: pair });

	// The 17-level lookup is rasterized at canvas size before use, including below 289px.
	const grade = graph.stage({
		source: fragment({ bytes: map }),
		inputs: { combineLut: -5 },
		uniforms: {
			intensityBrightness: 0.08,
			intensityContrast: 0.08,
			intensityShadow: -0.15,
			intensityHighlight: 0.2,
			intensityTemperature: -0.25,
			intensitySaturation: 0.08,
			intensityLightSensation: 0.08,
		},
	});
	const adjusted = graph.stage({
		source: fragment({ bytes: adjust }),
		inputs: { inputImage: layout, lut: grade },
		uniforms: { u_ScreenParams: screen, intensitySharp: 0 },
	});
	const foreground = graph.stage({
		source: fragment({ bytes: brilliance }),
		inputs: {
			pLut1: -1,
			pLut2: -2,
			nLut1: -3,
			nLut2: -4,
			inputImageTexture: adjusted,
		},
		uniforms: { ins: 0.775 },
	});
	return graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D base,grade;
 uniform float opacity;
 void main(){pixel=mix(texture(base,vUv),texture(grade,vUv),opacity);}`,
		}),
		inputs: { base: layout, grade: foreground },
		uniforms: { opacity: values[0] ?? 1 },
	});
}

function roundPanel({
	graph,
	screen,
	bytes,
	radius,
	fade,
}: {
	graph: LayerGraph;
	screen: number[];
	bytes: Buffer;
	radius: number;
	fade?: number;
}) {
	const unit = Math.min(screen[0], screen[1]) / 512;
	return graph.stage({
		source: fragment({ bytes }).replace(
			"#define v_p vUv",
			"#define v_p (vUv*u_ScreenParams.xy)"
		),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_radius: radius * unit,
			u_fade0: fade === undefined ? -0.1 : 0,
			u_fade1: fade === undefined ? 0 : unit * fade + 0.1,
		},
	});
}

function hoverPanel({
	graph,
	width,
	height,
	materials,
	animation,
	values,
	screen,
}: Composition) {
	const [round, material] = materials;
	const channel = layerAnimation({ animation });
	const [, dx = 0.05, dy = 0.05, dz = 0.05, scale = 1, fade = 0.25] = values;
	const [x, y, z, rx, ry, rz] = ["position", "orientation"].flatMap((name) =>
		[0, 1, 2].map((axis) =>
			channel({ name: "LumiLayer_29-trs#" + name + "#vector", axis })
		)
	);
	const masked = roundPanel({
		graph,
		screen,
		bytes: round,
		radius: 0,
		fade: 40 * fade,
	});
	const source = graph.place({ layer: masked, pose: { scale } });
	const aspect = width / height;
	const draw = camera({ graph, material, aspect, focal: 0.36 });
	// Displacements have 20x gain about the center of a 1280-unit square.
	return draw({
		source,
		scale: 1,
		clock: (f) => [
			((x(f) - 640) * dx * aspect) / 32,
			(-(y(f) - 640) * dy) / 32,
			(-z(f) * dz * aspect) / 32,
			0,
			...[rx(f), -ry(f), -rz(f)].map((v) => (v * Math.PI) / 180),
		],
	});
}

function floatingFrame({
	graph,
	width,
	height,
	materials,
	animation,
	screen,
}: Composition) {
	const [x, y, falloff, round, material] = materials;
	const channel = layerAnimation({ animation });
	const name = "LumiLayer_179-trs-blend#position#vector";
	const left = channel({ name });
	const top = channel({ name, axis: 1 });
	const defocus = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		strength: 20,
		maximum: 20,
		x,
		y,
	});
	const feather = 0.5 * (1 - 0.46508 * 0.5 ** 5.21286 - 0.33492 * 0.5);
	const background = graph.stage({
		source: fragment({ bytes: falloff }),
		inputs: { u_inputTexture: defocus },
		uniforms: {
			u_ScreenParams: screen,
			u_halfDiagonalLength: Math.SQRT1_2,
			u_geometricMeanSize:
				Math.sqrt(width * height) *
				Math.max(width / height, height / width) ** 0.25,
			u_center: [0.5, 0.5],
			u_roundness: 0,
			u_midpoint: 0.2875,
			u_featherPower: 1 / (0.38 * feather + 0.01),
			u_featherPivot: 0.5 - 0.17 * feather ** 2,
			u_highlight: 0,
			u_opacity: 0.09145862932,
			u_color: [0, 0, 0],
			u_transparent: 0,
		},
	});
	const source = roundPanel({ graph, screen, bytes: round, radius: 15 });
	const aspect = width / height;
	const draw = camera({ graph, material, aspect, focal: defaultFocal });
	return draw({
		source,
		background,
		scale: 0.68,
		clock: (f) => [(left(f) / 400 - 1) * aspect, 1 - top(f) / 400, 0],
	});
}

const builders = {
	"color-quad": colorQuad,
	triptych,
	"floating-frame": floatingFrame,
	"hover-panel": hoverPanel,
};
export function panelGraph({ kind, ...plan }: PanelPlan & { kind: PanelKind }) {
	const { width, height } = plan;
	const graph = layerGraph({ width, height });
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const layer = builders[kind]({ ...plan, graph, screen });
	graph.stage(sourceOverStage({ layer }));
	return graph;
}

export function openLayerPanels({
	kind,
	...session
}: LayerSession & { kind: PanelKind }) {
	const graph = panelGraph({
		kind,
		width: session.width,
		height: session.height,
		materials: materialStages(session),
		values: session.values,
		animation: session.data.animation,
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: kind === "triptych" ? undefined : session.values[0] },
	});
}
