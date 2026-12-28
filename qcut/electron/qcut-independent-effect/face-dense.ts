import { decodeLayerPng } from "./rgba-texture.js";
import { lineGeometry, lineVertex } from "./face-dense-lines.js";
import type { SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { denseBytes, denseSurface } from "./face-dense-stream.js";
import { scanMotion, glitchMotion } from "./face-dense-motion.js";
import { irisMask } from "./eye-glow.js";
import { faceGeometry, eyeSurface, surfacePacket } from "./tint-surface.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { pairedShaders, type Geometry } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import { meshObjects, meshSurface } from "./skinned-mesh.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

export interface DenseProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-dense";
	layout: "scan" | "glitch";
	requiresMatte: false;
	script: EffectAsset;
	mesh: EffectAsset;
	eyes?: EffectAsset;
	images: readonly (EffectAsset & { width: number; height: number })[];
	shaders: Readonly<Record<string, EffectAsset>>;
}

interface Scene {
	profile: DenseProfile;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}

function denseGeometry({
	bytes,
	layout,
}: {
	bytes: Buffer;
	layout: DenseProfile["layout"];
}) {
	const [object] = meshObjects({ bytes });
	if (object?.type !== 0x7c890592)
		throw new Error("Expected a dense face mesh.");
	const { uv, indices, attr } = meshSurface({ field: object.fields() });
	if (
		attr.skin ||
		uv.length !== denseSurface.height * 2 ||
		indices.length !== (layout === "scan" ? 10344 : 8820) ||
		indices.some((i) => i > 1500)
	)
		throw new Error("Unsupported dense face topology.");
	if (layout === "scan") return lineGeometry({ edges: indices });
	const points = Buffer.alloc(denseSurface.height * 16);
	for (let i = 0; i < uv.length; i += 2) {
		const u = uv[i],
			v = uv[i + 1];
		if (!(Math.abs(u) <= 4 && Math.abs(v) <= 4))
			throw new RangeError("Invalid dense face UV.");
		points.writeFloatLE(u, i * 8 + 8);
		points.writeFloatLE(v, i * 8 + 12);
	}
	return {
		points,
		indices: Buffer.from(
			indices.buffer,
			indices.byteOffset,
			indices.byteLength
		),
	};
}

export async function denseAssets({
	profile,
	signal,
}: {
	profile: DenseProfile;
	signal?: AbortSignal;
}) {
	const entries = Object.entries(profile.shaders);
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.mesh,
			profile.script,
			...profile.images,
			...entries.map(([, asset]) => asset),
			...(profile.eyes ? [profile.eyes] : []),
		],
	});
	if (!files) return;
	const start = profile.images.length + 2;
	return {
		geometry: denseGeometry({ bytes: files[0], layout: profile.layout }),
		images: files.slice(2, start),
		shaders: Object.fromEntries(
			entries.map(([name], i) => [name, files[start + i]])
		),
		eyes: profile.eyes
			? faceGeometry({ bytes: files[start + entries.length], eyes: true })
			: undefined,
	};
}

const vertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
out vec2 vUv;
out vec4 normalDepth;
float value(int i){return unpackCoord(ivec2(i,gl_VertexID));}
void main(){
 gl_Position=vec4(value(0),value(1),value(2),value(3));
 if(gl_Position.w<=0.)gl_Position=vec4(0.,0.,0.,1.);
 vUv=vec2(uv.x,1.-uv.y);
 normalDepth=vec4(vec3(value(4),value(5),value(6))*.5+.5,value(7));
}`;

interface Draw extends Scene {
	graph: LayerGraph;
	geometry: Geometry;
	shaders: Record<string, Buffer>;
	eyes?: ReturnType<typeof faceGeometry>;
}

function passes({ graph, shaders, width, height }: Draw) {
	function scaled({ factor }: { factor: number }) {
		return {
			width: Math.max(1, Math.floor(width / factor)),
			height: Math.max(1, Math.floor(height / factor)),
		};
	}
	function program({
		name,
		replace,
	}: {
		name: string;
		replace?: Record<string, string>;
	}) {
		return pairedShaders({
			fragment: shaders[name + ".frag"],
			vertex: shaders[name + ".vert"],
			replace,
		});
	}
	function blur({
		scan,
		input,
		range,
	}: {
		scan: boolean;
		input: number;
		range: number;
	}) {
		const material = program({ name: scan ? "gauss2" : "maskGuass" });
		const target = scaled({ factor: scan ? 1 : 8 });
		const sampler = scan ? "inputImageTexture" : "inputTexture";
		const vertical = graph.stage({
			...material,
			...target,
			inputs: { [sampler]: input },
			uniforms: { offsets: [0, range / height] },
		});
		return graph.stage({
			...material,
			...target,
			inputs: { [sampler]: vertical },
			uniforms: { offsets: [range / width, 0] },
		});
	}
	return { scaled, program, blur };
}

function scanGraph(draw: Draw) {
	const { graph, geometry, width, height, eyes, values, shaders } = draw;
	if (!eyes) throw new Error("Missing scan eye mesh.");
	const [color = 0.6, , , soft = 0.5, intensity = 0.5] = values;
	const { scaled, program, blur } = passes(draw);
	const half = scaled({ factor: 2 });
	const ratio = Math.max(0.5, Math.min(2, Math.min(width, height) / 720));
	const offsets = {
		texWOffset: (0.75 * ratio) / width,
		texHOffset: (0.75 * ratio) / height,
	};
	const motion = scanMotion(draw);
	let frame = motion({ seconds: 0 });
	let gain = 0;
	const mask = graph.stage({
		vertex: lineVertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { surface: -2 },
		uniforms: { canvas: [width, height] },
		source: layerShader({ body: "void main(){pixel=vec4(.5,.5,.5,1.);}" }),
	});
	const inner = graph.stage({
		...half,
		...program({
			name: "scan",
			replace: { mask2_center: "qClock.xy", mask2_span: "qClock.zw" },
		}),
		inputs: { inputImageTexture: mask },
		uniforms: { ...offsets, feather_span: 0.08 },
		clock: () => frame.inner,
	});
	const smooth = blur({ scan: true, input: inner, range: ratio });
	const eroded = graph.stage({
		...half,
		...program({ name: "erode" }),
		inputs: { inputImageTexture: smooth },
		uniforms: offsets,
	});
	const radial = graph.stage({
		...program({ name: "RBlur", replace: { light_pos: "qClock.xy" } }),
		inputs: { inputImageTexture: eroded },
		uniforms: {},
		clock: () => frame.center,
	});
	const glow = irisMask({
		graph,
		geometry: eyes,
		source: shaders["eye_part_faceu2991_xshader_xshader.frag"],
		texture: -4,
		canvas: { width, height },
		target: half,
	});
	graph.stage({
		...program({
			name: "fBlend",
			replace: {
				mask1_center: "qClock.xy",
				mask1_span: "qClock.zw",
				eyeLight_coef: "qExtra.x",
				global_intensity: "qExtra.y",
			},
		}),
		inputs: {
			inputImageTexture: 0,
			mesh_global: mask,
			mesh2: radial,
			eyeGlow: glow,
			u_ColTex: -3,
		},
		uniforms: { mask1_feather: 0.1, u_Offset: color, u_EyeStrength: soft * 2 },
		clock: () => [...frame.outer, frame.glow, gain],
	});
	return ({ dense, seconds }: { dense?: Buffer; seconds: number }) => {
		frame = motion({ dense, seconds });
		gain = dense ? (0.5 + 2.5 * intensity) * ratio : 0;
	};
}

const lines = {
	line1_P1: "qLine[0].xy",
	line1_P2: "qLine[0].zw",
	line2_P1: "qLine[1].xy",
	line2_P2: "qLine[1].zw",
	line3_P1: "qLine[2].xy",
	line3_P2: "qLine[2].zw",
	region_P1: "qLine[3].xy",
	region_P2: "qLine[3].zw",
	dis_ratio_line1: "qLine[4].x",
	dis_ratio_line2: "qLine[4].y",
	dis_ratio_line3: "qLine[4].z",
	scan_span: "qLine[4].w",
	p_scanline1: "qLine[5].x",
	p_scanline2: "qLine[5].y",
	p_scanline3: "qLine[5].z",
	p_regionL: "qLine[5].w",
	aroundL_max: "qLine[6].x",
	p_lowL: "qLine[6].y",
	iTime: "qLine[6].z",
	p_tatton: "qLine[6].w",
	isFaceOn: "qLine[7].x",
};

function glitchGraph(draw: Draw) {
	const { graph, geometry, width, height, values, shaders } = draw;
	const [background = 0.5, intensity = 0.5, color = 0.6] = values;
	const { scaled, program, blur } = passes(draw);
	const motion = glitchMotion(draw);
	let frame = motion({ seconds: 0 });
	const normal = graph.stage({
		vertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { surface: -1 },
		uniforms: {},
		source: layerShader({
			body: "in vec4 normalDepth; void main(){pixel=normalDepth;}",
		}),
	});
	const tattoo = graph.stage({
		vertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: {
			surface: -1,
			uFaceTexture0: -3,
			uFaceTexture1: -4,
			uFaceTexture2: -5,
		},
		source: fragment({
			bytes: shaders["eye3DMask.frag"],
			replace: { face_ratio: "qClock.x" },
		}).replace(/varying\s+(?:float|vec3)\s+\w+\s*;/g, ""),
		uniforms: {},
		clock: () => [frame.ratio],
	});
	const mask = graph.stage({
		...scaled({ factor: 8 }),
		...program({ name: "resize4down" }),
		inputs: { inputTexture: normal },
		uniforms: {},
	});
	const smooth = blur({ scan: false, input: mask, range: 8 });
	const feather = graph.stage({
		...scaled({ factor: 4 }),
		...program({ name: "upscale" }),
		inputs: { inputTexture: smooth },
		uniforms: {},
	});
	const final = program({ name: "finalRender", replace: lines });
	graph.stage({
		vertex: final.vertex,
		source: final.source.replace(
			"out vec4 pixel;",
			"out vec4 pixel;\nuniform vec4 qLine[8];"
		),
		inputs: {
			inputTexture: 0,
			face_normal: normal,
			texture_matE: feather,
			face_tatton: tattoo,
			u_ColTex: -2,
		},
		uniforms: {
			u_Offset: color,
			bg_intensity: background * 0.5,
			global_intensity: intensity * 2.5,
			iRes: [width, height],
		},
		samples: [{ name: "qLine", width: 4, count: 8, sample: () => frame.lines }],
	});
	return ({ dense, seconds }: { dense?: Buffer; seconds: number }) => {
		frame = motion({ dense, seconds });
	};
}

export async function openDenseFace({
	profile,
	values,
	width,
	height,
	signal,
	readFace,
}: Scene & {
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		denseAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing dense face assets.");
	const graph = layerGraph({ width, height });
	const draw = { ...assets, graph, profile, width, height, values };
	const update =
		profile.layout === "scan" ? scanGraph(draw) : glitchGraph(draw);
	const images = await Promise.all(
		profile.images.map(({ width: w, height: h }, i) =>
			assets.images[i][25] === 6
				? decodeLayerPng({ png: assets.images[i], width: w, height: h, signal })
				: decodeEffectImage({ bytes: assets.images[i], pixels: w * h, signal })
		)
	);
	const empty = Buffer.alloc(denseBytes);
	const blank = assets.eyes ? Buffer.alloc(eyeSurface.width * 4) : undefined;
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [
				...(assets.eyes ? [eyeSurface] : []),
				denseSurface,
				...profile.images.map(({ width, height }) => ({ width, height })),
			],
		},
		pixels: [...images, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			if (sample && sample.dense?.length !== denseBytes)
				throw new Error("Missing dense face surface.");
			update({ dense: sample?.dense, seconds });
			const packets: Buffer[] = [
				graph.timing({ seconds, duration, time: seconds }),
			];
			if (blank)
				packets.push(
					Buffer.from([1]),
					sample ? surfacePacket({ sample, eyes: true }) : blank
				);
			packets.push(Buffer.from([1]), sample?.dense ?? empty);
			return packets;
		},
	});
}
