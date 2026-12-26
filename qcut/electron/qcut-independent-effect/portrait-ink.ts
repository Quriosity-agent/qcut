import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	portraitStampScale,
	spriteStream,
	type StrokeOptions,
} from "./contour-sprites.js";
import { createContourReader, type MatteContour } from "./matte-contours.js";

const glyphs = 75;

export function premultiplyInk({ pixels }: { pixels: readonly Buffer[] }) {
	// The first three images are a LUT, a palette and an occlusion mask.
	for (const rgba of pixels.slice(3)) {
		for (let i = 0; i < rgba.length; i += 4) {
			const alpha = rgba[i + 3];
			if (alpha === 255) continue;
			for (let j = i; j < i + 3; j++)
				rgba[j] = Math.round((rgba[j] * alpha) / 255);
		}
	}
}

export function inkPositions({
	contour,
	maskWidth,
	maskHeight,
	slots,
	ratio,
}: {
	contour?: MatteContour;
	maskWidth: number;
	maskHeight: number;
	slots: Float32Array;
	ratio: number;
}) {
	if (!contour) return 0;
	const { points } = contour;
	const n = points.length / 2 - 1;
	if (n <= 0) return 0;
	if (slots.length < glyphs * 4)
		throw new RangeError("Incomplete ink atlas buffer.");
	for (let k = 1; k <= glyphs; k++) {
		const s = k * ((n / glyphs) * 0.75) + n * 1.69;
		const start = (Math.floor(s) % n) * 2;
		const end = (Math.floor(s + n / 40) % n) * 2;
		const i = (k - 1) * 4;
		slots[i] = (points[start] / maskWidth) * 2 - 1;
		slots[i + 1] = 1 - (points[start + 1] / maskHeight) * 2;
		// The material quantizes the biased tangent before rotating the quad.
		slots[i + 2] =
			0.2 + ((points[end] - points[start]) / maskWidth) * ratio * 0.2;
		slots[i + 3] =
			0.2 + ((points[start + 1] - points[end + 1]) / maskHeight) * 0.2;
	}
	return glyphs;
}

function inkStream() {
	return spriteStream({
		capacity: glyphs,
		plates: 2,
		varyings: "out vec4 screenPos; flat out int plate;",
		vertexBody: `
   plate=-sprite;
   if(plate>0){
    gl_Position=vec4(corner,0.,1.);
    screenPos=gl_Position;
    vUv=coord;
    return;
   }
   vec2 tangent=.2-data.zw;
   if(dot(tangent,tangent)==0.)return;
   vec2 axis=normalize(tangent);
   vec2 at=vec2(coord.x-.5,coord.y)*qClock.z*qClock.w;
   vec2 offset=mat2(axis.x,axis.y,-axis.y,axis.x)*at;
   gl_Position=vec4(data.xy+offset/vec2(qClock.w,1.),0.,1.);
   screenPos=gl_Position;
   int tile=74-sprite;
   vUv=vec2((float(tile%15)+coord.x)*.0666667,(float(tile/15)+1.-coord.y)*.2);`,
	});
}

function animatedInk({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replace(
			"uniform sampler2D _MainTex;",
			`uniform sampler2D f0, f1, f2, f3;
 vec4 frame(vec2 pos){
  if(qClock.y<.5)return texture(f0,pos);
  if(qClock.y<1.5)return texture(f1,pos);
  if(qClock.y<2.5)return texture(f2,pos);
  return texture(f3,pos);
 }`
		)
		.replaceAll("texture2D(_MainTex,", "frame(");
}

// With SRC_ALPHA blending an opaque first draw and a second draw of the
// same RGB leave alpha 1-t+t². Restore the plate before stamping glyphs.
const loadPlate = `void main(){
 if(plate>0){
  pixel=texture(background,vUv);
  pixel.a=plate==2?1.:.5-sqrt(max(.0,pixel.a-.75));
  return;
 }`;

export function inkGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	shaders,
}: StrokeOptions) {
	const graph = layerGraph({ width, height });
	const reader = createContourReader({ width: maskWidth, height: maskHeight });
	const data = inkStream();
	const [colOffset = 0.2, input = 0.21, y = 0.2, x = 0.8, grayIns = 0.8] =
		values;
	const ratio = width / height;
	const factor = input * 1.008 - 0.368;
	const scale = portraitStampScale({
		size: (factor < 0.37 ? 1.5 * factor + 0.9 : 2 * factor + 0.715) * 0.2,
		ratio,
	});
	const size = scale * 2 * Math.max(ratio, 1);
	const common = {
		u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
		size,
		firstSize: size,
		centerX: 1.6 * x - 0.28,
		centerY: 1.6 * y - 0.3,
		colOffset,
	};
	let count = 0;
	const clock = ({ seconds }: { seconds: number }) => [
		count,
		Math.floor(Math.round(seconds * 1e6) / 250000) % 4,
		scale,
		ratio,
	];
	const base = graph.stage({
		source: animatedInk({ bytes: shaders[0] }),
		inputs: {
			inputImageTexture: 0,
			myfilter: -3,
			colTex: -4,
			f0: -6,
			f1: -7,
			f2: -8,
			f3: -9,
		},
		uniforms: { ...common, filterHow: 0.8, alpha: 1, grayIns },
		clock,
	});
	const layer = graph.stage({
		geometry: data.geometry,
		depthClear: "particles",
		vertex: data.vertex,
		source: animatedInk({ bytes: shaders[1] })
			.replace(
				"varying vec4 screenPos;",
				"in vec4 screenPos; flat in int plate; uniform sampler2D background;"
			)
			.replace(/void main\(\)\s*\{/, loadPlate),
		inputs: {
			oriimg: 0,
			background: base,
			positions: -2,
			mask: -1,
			sucaimask: -5,
			colTex: -4,
			f0: -10,
			f1: -11,
			f2: -12,
			f3: -13,
		},
		uniforms: { ...common, alphaFactor: 1 },
		clock,
	});
	const grain = graph.stage({
		source: fragment({ bytes: shaders[2] })
			.replace("uniform int lightNoise;", "const int lightNoise=5;")
			.replace("uniform int darkNoise;", "const int darkNoise=25;"),
		inputs: { inputImageTexture: layer },
		uniforms: {},
	});
	graph.stage({
		source: `#version 410 core
 in vec2 vUv;
 uniform sampler2D drawn,src;
 out vec4 pixel;
 void main(){
  vec4 c=texture(drawn,vUv);
  pixel=c+texture(src,vUv)*(1.-c.a);
 }`,
		inputs: { drawn: grain, src: 0 },
		uniforms: {},
	});
	return {
		...graph,
		data,
		update({ bytes }: { bytes: Uint8Array }) {
			count = inkPositions({
				contour: reader({ bytes })[0],
				maskWidth,
				maskHeight,
				slots: data.slots,
				ratio,
			});
		},
	};
}
