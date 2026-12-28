import { numbers, readAnimationLiteral } from "./animation-literal.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	layerGraph,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { dispersionMotion } from "./portrait-dispersion-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, faceMaskFragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import {
	crowdSurface,
	faceGeometry,
	faceSurfaceVertex,
	surfacePacket,
} from "./tint-surface.js";

interface Options {
	width: number;
	height: number;
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	mesh?: Buffer;
	readFace?: () => FacePropSample | null;
}

function lumaTable({
	graph,
	bytes,
	script,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	script: Buffer;
}) {
	const points = numbers(
		readAnimationLiteral({ text: script.toString(), name: "ctrl_pts" })
	);
	const count = (points.length + 4) / 6;
	if (!Number.isInteger(count) || count < 2 || count > 25)
		throw new Error("Invalid luma curve.");
	const pairs = Array.from(
		{ length: points.length / 2 },
		(_, i) => "vec2(" + points[2 * i] + "," + points[2 * i + 1] + ")"
	);
	// The LUT only changes when opening a new package. Use its control points as shader constants.
	const source = fragment({ bytes })
		.replace(
			"uniform vec2 controlPoints[MAX_POINTS];",
			"const vec2 controlPoints[" +
				pairs.length +
				"]=vec2[](" +
				pairs.join(",") +
				");"
		)
		.replace("uniform int pointsNums;", "const int pointsNums=" + count + ";")
		.replace(
			/vec2 getControlPoints\(int index\)[\s\S]*?return res;\s*}/,
			"vec2 getControlPoints(int index){return controlPoints[index];}"
		);
	return graph.stage({
		source,
		inputs: {},
		uniforms: {},
		width: 1024,
		height: 1,
	});
}

function dispersionFace({
	graph,
	width,
	height,
	mesh,
	readFace,
	bytes,
}: Pick<Options, "width" | "height" | "mesh" | "readFace"> & {
	graph: LayerGraph;
	bytes: Buffer;
}) {
	if (!mesh) throw new Error("Incomplete dispersion surface.");
	const pixels = Buffer.alloc(crowdSurface.width * 4);
	const layer = graph.stage({
		geometry: faceGeometry({ bytes: mesh, crowd: true }),
		vertex: faceSurfaceVertex,
		source: faceMaskFragment({ bytes }),
		inputs: { surface: -2 },
		uniforms: { canvas: [width, height] },
		depthClear: "transparent-replace",
	});
	function update() {
		const sample = readFace?.();
		if (sample) surfacePacket({ sample, crowd: true }).copy(pixels);
		else pixels.fill(0);
	}
	return { layer, update, data: { bytes: pixels, texture: crowdSurface } };
}

export function portraitDispersion({
	width,
	height,
	script,
	shaders,
	mesh,
	values,
	readFace,
}: Options) {
	if (shaders.length !== 18) throw new Error("Incomplete dispersion material.");
	const [
		alpha,
		lut,
		color,
		h,
		v,
		outline,
		cut,
		brightness,
		grain,
		mix,
		matte,
		displace,
		rays,
		dust,
		twins,
		mask,
		edges,
		finish,
	] = shaders;
	const at = dispersionMotion({ script, values });
	const graph = layerGraph({ width, height });
	const screen = { u_ScreenParams: screenParams({ width, height }) };
	// The zero-radius pass must preserve the source, including alpha. Gaussian weighting would evaluate 0 / 0.
	const blurSources = [h, v].map((bytes) =>
		fragment({ bytes })
			.replace(
				/void main\(\)\s*\{/,
				"void main(){if(qClock.x<1.){pixel=texture(u_albedo,vUv);return;}"
			)
			.replace("uniform int BlurSize;", "\n#define BlurSize int(qClock.x)\n")
	);
	function blur({
		layer,
		size,
		x,
		y = x,
	}: {
		layer: number;
		size: (f: FrameTime) => number;
		x: number;
		y?: number;
	}) {
		let output = layer;
		for (const [index, step] of [x, y].entries()) {
			if (!step) continue;
			output = graph.stage({
				source: blurSources[index],
				inputs: { u_albedo: output },
				uniforms: { ...screen, u_BlurStep: step },
				clock: (f) => [Math.max(0, size(f))],
			});
		}
		return output;
	}
	function extract({
		layer,
		soft,
		dark,
	}: {
		layer: number;
		soft: number;
		dark: (f: FrameTime) => number;
	}) {
		return graph.stage({
			source: fragment({ bytes: brightness, replace: { u_dark: "qClock.x" } }),
			inputs: { u_albedo: layer },
			uniforms: { u_darkSoft: soft },
			clock: (f) => [dark(f)],
		});
	}
	function noise({ layer }: { layer: number }) {
		return graph.stage({
			source: fragment({ bytes: dust, replace: { u_process: "qClock.x" } }),
			inputs: { inputTexture: layer },
			uniforms: {},
			clock: (f) => [at(f).progress],
		});
	}
	const faded = graph.stage({
		source: fragment({ bytes: alpha, replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_albedo: 0 },
		uniforms: {},
		clock: (f) => [at(f).opacity],
	});
	const table = lumaTable({ graph, script, bytes: lut });
	const graded = graph.stage({
		source: fragment({ bytes: color, replace: { intensityY: "qClock.x" } }),
		inputs: {
			inputImageTexture: faded,
			lutY: table,
			lutR: table,
			lutG: table,
			lutB: table,
		},
		uniforms: { intensityR: 0, intensityG: 0, intensityB: 0 },
		clock: (f) => [at(f).curve],
	});
	const softMatte = blur({ layer: -1, size: () => 8, x: 1 });
	const outlineLayer = graph.stage({
		source: fragment({ bytes: outline, replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_albedo: 0, u_mattingBlurTex: softMatte },
		uniforms: { ...screen, u_intensity: 1 },
		clock: (f) => [at(f).background],
	});
	const background = graph.stage({
		source: fragment({ bytes: cut }),
		inputs: { u_albedo: outlineLayer, u_matting: -1 },
		uniforms: {},
	});
	const highlights = extract({ layer: background, soft: 97, dark: () => 165 });
	const diffuse = blur({ layer: highlights, size: (f) => at(f).blur, x: 0.5 });
	const trail = blur({
		layer: diffuse,
		size: (f) => at(f).motionBlur,
		x: 1,
		y: 0,
	});
	const speckle = graph.stage({
		source: fragment({
			bytes: grain,
			replace: { u_process: "qClock.x", u_intensity: "qClock.y" },
		}),
		inputs: { inputTexture: trail },
		uniforms: {},
		clock: (f) => [at(f).progress, at(f).grain],
	});
	const base = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { u_albedo: speckle, u_baseTex: graded, u_mattingTex: softMatte },
		uniforms: {},
	});
	const person = graph.stage({
		source: fragment({ bytes: matte }),
		inputs: { u_albedo: 0, u_matting: -1 },
		uniforms: {},
	});
	const warped = graph.stage({
		source: fragment({
			bytes: displace,
			replace: { u_Scale: "vec2(qClock.x)", u_Evolution: "qClock.y" },
		}),
		inputs: { inputImageTexture: person },
		uniforms: {
			...screen,
			u_Cycle: 100,
			u_Offset: [0, 0],
			u_Rotate: 0,
			u_type: 0,
			u_Complexity: 1,
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Brightness: 0,
			u_Contrast: 0.01,
			u_Range: 0.3,
			u_fix_type: 0,
			motion_tile_type: 0,
		},
		clock: (f) => [at(f).quantity, (at(f).motion * 280) / 36],
	});
	const lines = graph.stage({
		source: fragment({ bytes: rays, replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_albedo: warped },
		uniforms: screen,
		clock: (f) => [at(f).beams],
	});
	const outer = extract({ layer: lines, soft: 82, dark: () => 92 });
	const halo = noise({
		layer: blur({ layer: outer, size: (f) => at(f).spread, x: 0.7 }),
	});
	const pair = graph.stage({
		source: fragment({
			bytes: twins,
			replace: {
				u_pos: "qClock.xy",
				u_scale: "qClock.zw",
				u_Alpha: "qExtra.x",
				u_progress: "qExtra.y",
			},
		}),
		inputs: { u_albedo: halo, u_filterTex: -3, u_ori: base },
		uniforms: {},
		clock: (f) => [
			...at(f).position,
			...at(f).scale,
			at(f).fade,
			at(f).progress,
		],
	});
	const face = dispersionFace({
		graph,
		width,
		height,
		mesh,
		bytes: mask,
		readFace,
	});
	const protect = blur({ layer: face.layer, size: () => 16, x: 4 });
	const detail = graph.stage({
		source: fragment({ bytes: edges, replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_albedo: person, u_sourceTex: person },
		uniforms: { ...screen, u_intensity: 1.898 },
		clock: (f) => [at(f).detail],
	});
	const contour = extract({ layer: detail, soft: 82, dark: (f) => at(f).dark });
	const inner = noise({
		layer: blur({ layer: contour, size: (f) => at(f).softness, x: 0.4, y: 1 }),
	});
	graph.stage({
		source: fragment({
			bytes: finish,
			replace: {
				u_manFilterInensity: "qClock.x",
				u_progress: "qClock.y",
				u_Alpha: "qClock.z",
				u_lightAlpha: "qClock.w",
			},
		}),
		inputs: {
			u_albedo: inner,
			u_filterTex: -5,
			u_manFilterTex: -4,
			u_matting: -1,
			u_input: 0,
			u_ori: pair,
			u_faceMaskTex: protect,
		},
		uniforms: { u_pos: [0, 0], u_scale: [1, 1] },
		clock: (f) => [at(f).detail, at(f).progress, at(f).tint, at(f).light],
	});
	compositeLastLayer({ graph });
	return Object.assign(graph, {
		data: face.data,
		update: face.update,
		indices: (frame: Pick<FrameTime, "seconds">) => ({
			streams: [at(frame).filter],
			clips: [],
		}),
	});
}
