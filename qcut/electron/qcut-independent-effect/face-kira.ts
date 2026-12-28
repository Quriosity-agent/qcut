import { dvDetail } from "./dv-passes.js";
import type { LayerGraph } from "./layer-composition.js";
import type { faceGeometry } from "./tint-surface.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import { faceCoverage } from "./face-mask.js";
import { kiraSurface } from "./face-kira-points.js";

export interface KiraMaterial {
	graph: LayerGraph;
	width: number;
	height: number;
	geometry: ReturnType<typeof faceGeometry>;
	shaders: Buffer[];
	controls: number[];
	active: () => number;
}

export function kiraParticles({
	graph,
	width,
	height,
	active,
	plate,
	vertex,
	shader,
	inputs,
	uniforms,
	diameter,
	points = false,
	straightAlpha = false,
}: Pick<KiraMaterial, "graph" | "width" | "height" | "active"> & {
	plate: number;
	vertex: Buffer;
	shader: Buffer;
	inputs: Record<string, number>;
	uniforms: Record<string, number | number[]>;
	diameter: number;
	points?: boolean;
	straightAlpha?: boolean;
}) {
	const common = pairedShaders({
		vertex,
		fragment: shader,
		replace: { timer: "qClock.y" },
	});
	const capacity = (kiraSurface.width * kiraSurface.height) / 2;
	const original = common.vertex
		.replace(
			"#define position vec3(qPos,0.)",
			`#define position vec3((vec2(gl_InstanceID%64, gl_InstanceID/64)+.5)/64.,${diameter.toFixed(2)})`
		)
		.replace("#define texcoord0 qUv", "#define texcoord0 qPos")
		.replace(/\bgl_PointSize\b/g, "diameter")
		.replace("void main", "float diameter;\nvoid sprite");
	const particles = graph.stage({
		geometry: {
			points: Buffer.alloc(64),
			indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
			instances: capacity,
		},
		depthClear: "particles",
		inputs: { ...inputs, u_albedo1: plate },
		uniforms: { ...uniforms, canvas: [width, height] },
		clock: ({ seconds }) => [active(), seconds],
		vertex:
			original +
			`
out vec2 corner;
uniform vec2 canvas;
void main() {
	gl_Position=vec4(2.,2.,0.,1.);
	if(gl_InstanceID>=int(qClock.x))return;
	corner=vec2(qUv.x,1.-qUv.y);
	sprite();
	${points ? "gl_Position.xy+=qPos*diameter/canvas;" : ""}
}`,
		source:
			common.source
				.replaceAll("gl_PointCoord", "corner")
				.replace("void main", "in vec2 corner;\nvoid sprite") +
			`
// Write additive RGB to a transparent sprite plate. Black texels must not obscure earlier stars.
void main(){
	sprite();
	${straightAlpha ? "pixel.rgb*=pixel.a;" : ""}
 float peak=max(max(pixel.r,pixel.g),pixel.b);
	if(peak<=0.)discard;
	pixel=vec4(pixel.rgb/peak,peak);
}`,
	});
	return graph.stage({
		source: `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform sampler2D image,glints;
void main(){ pixel=texture(image,vUv)+vec4(texture(glints,vUv).rgb,0.); }`,
		inputs: { image: plate, glints: particles },
		uniforms: {},
	});
}

export function goldGlitter(surface: KiraMaterial) {
	const { graph, width, height, controls, shaders } = surface;
	if (shaders.length !== 15 || controls.length !== 7)
		throw new Error("Incomplete golden sparkle material.");
	const [
		mask,
		grade,
		eyes,
		edge,
		edgeVertex,
		blur,
		blurVertex,
		merge,
		tint,
		vertex,
		shader,
		mix,
		shift,
		overlay,
		placement,
	] = shaders;
	const [intensity, range, filter, size, number, texture, color] = controls;
	const face = faceCoverage({ ...surface, mask });
	const eyeGeometry = {
		...surface.geometry,
		points: Buffer.from(surface.geometry.points),
	};
	for (let i = 8; i < eyeGeometry.points.length; i += 16) {
		eyeGeometry.points.writeFloatLE(
			eyeGeometry.points.readFloatLE(i) * 2 - 0.5,
			i
		);
		eyeGeometry.points.writeFloatLE(
			eyeGeometry.points.readFloatLE(i + 4) * 4 - 1.75,
			i + 4
		);
	}
	const eye = faceCoverage({
		...surface,
		geometry: eyeGeometry,
		mask: eyes,
		image: -5,
	});
	const graded = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { u_src: 0, u_lut: -4 },
		uniforms: { u_intensity: filter },
	});
	const input = kiraBloom({
		graph,
		plate: graded,
		range,
		blur,
		blurVertex,
		edge,
		edgeVertex,
	});
	const lit = graph.stage({
		source: fragment({ bytes: merge }).replace(
			"texture2D(maskTex, uv).r",
			"(1.-texture2D(maskTex,uv).a+texture2D(maskTex,uv).r)"
		),
		inputs: { baseTex: graded, edgeTex: input, maskTex: eye },
		uniforms: {
			u_AlbedoColor1: [246 / 255, 1, 5 / 255, 1],
			u_AlbedoColor2: [1, 5 / 255, 5 / 255, 1],
			colOffset: color,
			edgeInt: intensity * 4,
		},
	});
	const plate = graph.stage({
		source: fragment({ bytes: tint }),
		inputs: { inputImageTexture: lit, inputImageTexture2: -6 },
		uniforms: { uniAlpha: filter },
	});
	const stars = kiraParticles({
		...surface,
		plate,
		vertex,
		shader,
		diameter: 200,
		points: true,
		inputs: { u_Input: -7, u_Input2: -8, u_KiraTexture: -9 },
		uniforms: {
			kira1_scale: size * 0.8,
			kira2_scale: size * 0.8,
			kira1_bright: 1,
			kira2_bright: 1,
			numberIntensity: number * 0.8,
			rotateIntensity: 0,
		},
	});
	const protectedStars = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { u_base: plate, u_src0: stars, u_mask: face },
		uniforms: {},
	});
	const shifted = graph.stage({
		source: fragment({ bytes: shift }),
		inputs: { inputImageTexture: protectedStars, alphaTexture: lit },
		uniforms: {
			imageWidth: 1080,
			imageHeight: 1920,
			rx: 5.8,
			ry: 1.3,
			gx: 3.2,
			gy: 0.7,
			bx: -1.7,
			by: 2,
			flagFloat: 1,
		},
	});
	const aspect = 500 / 281;
	const span = Math.max(width, height, Math.min(width, height) * aspect);
	graph.stage({
		...pairedShaders({ vertex: placement, fragment: overlay }),
		inputs: { u_base: shifted, u_src0: -10 },
		uniforms: {
			u_screen_size: [width, height],
			u_size: [span, span / aspect],
			u_position: [width / 2, height / 2],
			u_anchor: [0.5, 0.5],
			u_scale: 1,
			u_angle: width > height ? 0 : 90,
			u_opacity0: texture,
		},
	});
}

export function kiraBloom({
	graph,
	plate,
	range,
	blur,
	blurVertex,
	edge,
	edgeVertex,
}: {
	graph: LayerGraph;
	plate: number;
	range: number;
	blur: Buffer;
	blurVertex: Buffer;
	edge?: Buffer;
	edgeVertex?: Buffer;
}) {
	const grid = { width: 429, height: 762 };
	const step = { recScreenWidth: 0.00277778, recScreenHight: 0.00138889 };
	const input =
		edge && edgeVertex
			? graph.stage({
					...pairedShaders({ vertex: edgeVertex, fragment: edge }),
					...grid,
					inputs: { inputImageTexture: plate },
					uniforms: { ...step, edgeRange: 1.8 },
				})
			: plate;
	return kiraBlur({
		graph,
		plate: input,
		range,
		grid,
		step,
		sampler: "inputImageTexture",
		kernel: pairedShaders({ vertex: blurVertex, fragment: blur }),
	});
}

export function kiraBlur({
	graph,
	plate,
	range,
	grid,
	step,
	sampler,
	kernel,
}: {
	graph: LayerGraph;
	plate: number;
	range: number;
	grid: { width: number; height: number };
	step: { recScreenWidth: number; recScreenHight: number };
	sampler: "srcTex" | "inputImageTexture";
	kernel: ReturnType<typeof pairedShaders>;
}) {
	let input = plate;
	for (const radius of [range * 2, range]) {
		for (const horizontal of [true, false]) {
			input = graph.stage({
				...kernel,
				...grid,
				inputs: { [sampler]: input },
				uniforms: {
					recScreenWidth: horizontal ? step.recScreenWidth : 0,
					recScreenHight: horizontal ? 0 : step.recScreenHight,
					blurRange: radius,
				},
			});
		}
	}
	return input;
}

export function kiraSharpness({
	graph,
	width,
	height,
	input,
	blur,
	step,
	sharpness,
	shaders,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	input: number;
	blur: number;
	step: number;
	sharpness: number;
	shaders: Buffer[];
}) {
	const [horizontal, vertical, x, y] = shaders;
	let plate = input;
	for (const bytes of [horizontal, vertical])
		plate = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: plate },
			uniforms: { inputWidth: width, inputHeight: height, blurSize: blur },
		});
	const [first, second] = dvDetail({
		width,
		height,
		x,
		y,
		input: plate,
		step,
		sharpness,
	});
	graph.stage(first);
	return graph.stage(second);
}
