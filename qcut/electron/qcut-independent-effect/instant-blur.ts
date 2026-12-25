import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { numbers, readAnimationLiteral } from "./animation-literal.js";

// Sample the matte at eight neighboring points measured in original frame pixels.
const dilation = `#version 410 core
uniform vec2 canvas;
out vec2 vUv;
out vec2 textCoord[8];
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4(vUv*2.-1.,0.,1.);
 vec2 p=vec2(vUv.x,1.-vUv.y);
 vec2 axis=(1./canvas)*120.;
 vec2 corner=axis*inversesqrt(2.);
 textCoord[0]=p+vec2(axis.x,0.);
 textCoord[1]=p-vec2(axis.x,0.);
 textCoord[2]=p+vec2(0.,axis.y);
 textCoord[3]=p-vec2(0.,axis.y);
 textCoord[4]=p+corner;
 textCoord[5]=p-corner;
 textCoord[6]=p+vec2(corner.x,-corner.y);
 textCoord[7]=p+vec2(-corner.x,corner.y);
}`;
export function instantBlurGraph({
	width,
	height,
	values,
	shaders,
	script,
	maskWidth,
	maskHeight,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	maskWidth: number;
	maskHeight: number;
}) {
	if (
		shaders.length !== 3 ||
		![width, height, maskWidth, maskHeight].every(
			(n) => Number.isSafeInteger(n) && n > 0
		)
	)
		throw new RangeError("Invalid instant blur inputs.");
	const graph = layerGraph({ width, height });
	const [blur = 1, range = 1] = values;
	if (![blur, range].every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
		throw new RangeError("Invalid instant blur controls.");
	const text = script.toString("utf8");
	const channels = [
		"uScanLineJitter_x",
		"uScanLineJitter_y",
		"uColorDrift_x",
		"uColorDrift_y",
	];
	const tracks = channels.map((name) =>
		numbers(readAnimationLiteral({ text, name }))
	);
	if (tracks.some((track) => !track.length))
		throw new Error("Missing instant blur keyframes.");
	const pre = graph.stage({
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
		vertex: dilation,
		inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
		uniforms: { canvas: [width, height] },
		source: fragment({ bytes: shaders[1] }).replace(
			"varying vec2 textCoord",
			"in vec2 textCoord"
		),
	});
	const jitter = graph.stage({
		inputs: { inputImageTexture: pre, inputImageTexture3: 0 },
		uniforms: {
			imageWidth: width,
			imageHeight: height,
			blurStep: [3 * blur, 0],
			uHorizontalShake: 0,
			uTimeStamp: 0,
		},
		source: fragment({
			bytes: shaders[2],
			replace: Object.fromEntries(
				channels.map((name, j) => [name, "qClock." + "xyzw"[j]])
			),
		}),
		clock: ({ seconds }) => {
			// SeekMode subtracts the 200 ms segment start after converting the absolute timestamp to seconds.
			// Reordering this at boundaries like 0.5 s advances the jitter pattern by one frame.
			const us = Math.max(0, Math.round(seconds * 1e6));
			const local = (us + 200000) / 1e6 - 0.2;
			const id = Math.floor(local * 30);
			return tracks.map((track) => track[id % track.length] * range);
		},
	});
	graph.stage({
		inputs: { u_OutputTex: jitter, u_InputTex: 0 },
		uniforms: {},
		source: fragment({ bytes: shaders[0] }),
	});
	return graph;
}
