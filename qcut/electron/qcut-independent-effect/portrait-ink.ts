import { sourceOverStage } from "./source-composite.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	portraitStampScale,
	stampStream,
	contourStamps,
	type StrokeOptions,
} from "./contour-sprites.js";
import { createContourReader, type MatteContour } from "./matte-contours.js";

const glyphs = 75;

export function premultiplyInk({ pixels }: { pixels: readonly Buffer[] }) {
	// The first three images are a LUT, a palette and an occlusion mask.
	premultiplyRgba({ pixels: pixels.slice(3) });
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
	return contourStamps({
		contour,
		maskWidth,
		maskHeight,
		ratio,
		slots,
		count: glyphs,
		positionAt: ({ length, index }) =>
			index * ((length / glyphs) * 0.75) + length * 1.69,
		divisor: 40,
	});
}
function inkStream() {
	return stampStream({
		capacity: glyphs,
		plates: 2,
		tile: `int tile=74-sprite;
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
	graph.stage(sourceOverStage({ layer: grain }));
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
