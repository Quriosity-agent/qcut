import { type LayerGraph, layerShader } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import { doodleColors, type DoodleTime } from "./doodle-clock.js";
import { doodlePoints, type DoodleShapes } from "./doodle-stream.js";

function quads({ count }: { count: number }) {
	const values = new Float32Array(count * 16);
	const indices = new Uint16Array(count * 6);
	for (let i = 0; i < count; i++) {
		const start = 4 * i;
		values.set([i, 0, 0, 1, i, 1, 1, 1, i, 2, 1, 0, i, 3, 0, 0], i * 16);
		indices.set(
			[start, start + 1, start + 3, start + 1, start + 2, start + 3],
			i * 6
		);
	}
	return {
		points: Buffer.from(values.buffer),
		indices: Buffer.from(indices.buffer),
	};
}
const stickers = quads({ count: 32 });
const border = quads({ count: doodlePoints });

const stickerVertex = `#version 410 core
layout(location=0) in vec2 index;
layout(location=1) in vec2 corner;
uniform vec4 tiles[96];
out vec2 vUv;
flat out int id;
flat out vec4 tile;
void main(){
 int slot=int(index.x),i=int(index.y);
 id=slot;
 tile=tiles[3*slot+2];
 vec4 xy=tiles[3*slot+i/2];
 vec2 uv=i%2==0?xy.xy:xy.zw;
 gl_Position=vec4((uv-.5)*vec2(2.,-2.),0.,1.);
 vUv=vec2(corner.x,1.-corner.y);
}`;
const stickerSource = layerShader({
	body: `
uniform sampler2D atlas;
flat in int id;
flat in vec4 tile;
void main(){
 vec2 p=vUv-.5;
 if(id==0)p*=qClock.xy;
 else{
  p*=qClock.z;
  // Each bank has sixteen tiles. Only the first bank has a headline.
  if(id%2==1)p*=qExtra.x;
  else if(id!=16){
   float c=cos(qClock.w),s=sin(qClock.w);
   vec2 ratio=vec2(tile.z/tile.w,1.);
   p=mat2(c,-s,s,c)*(p*ratio)*1.3/ratio;
  }
 }
 if(any(greaterThan(abs(p),vec2(.5))))discard;
 vec2 uv=tile.xy+clamp((p+.5)*tile.zw,vec2(.5),tile.zw-.5);
 pixel=texture(atlas,uv/vec2(textureSize(atlas,0)));
}`,
});

export function doodleLayers({
	width,
	height,
	maskWidth,
	maskHeight,
	graph,
	shaders,
	slots,
}: {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	graph: LayerGraph;
	shaders: readonly Buffer[];
	slots: Float32Array;
}) {
	const [vertex, paint, , blend] = shaders;
	let stamp: DoodleTime;
	let shapes: DoodleShapes;
	const aspect = width / height;
	const diameter = (0.05 / (aspect + 0.0001)) * (height > width ? 0.75 : 1);
	const edge = pairedShaders({
		vertex,
		fragment: paint,
		mesh: true,
		replace: {
			entityNum: "qClock.x",
			lineType: "qClock.y",
			lineTop: "qClock.z",
			lineBottom: "qClock.w",
			timeStep: "qExtra.x",
			lineAnimationType: "qExtra.y",
			lineColor1: "ink[0]",
			lineColor2: "ink[1]",
		},
	});
	const line = graph.stage({
		source: edge.source.replace(
			"void main()",
			"uniform vec3 ink[2];\nvoid main()"
		),
		vertex:
			edge.vertex
				.replace(
					"#define position vec3(qPos,0.)",
					"uniform sampler2D pathImage;\nuniform vec2 diameter, viewport, contourGrid;\nvec3 position;"
				)
				.replace("void main()", "void dab()") +
			`
 void main(){
  int slot=int(qPos.x);
  // Style 1 discards every vertex its source shader projects.
  if(qPos.x>=qExtra.w || qClock.y==1.){gl_Position=vec4(2.,2.,0.,1.);return;}
  vec4 bytes=texelFetch(pathImage,ivec2(slot,0),0);
  vec2 center=(bytes.xz*65280.+bytes.yw*255.)/65535.;
  // Recover the seven-point running mean before projecting noisy brush tips.
  center=round(center*contourGrid)/contourGrid;
  vec2 uv=(center*viewport+.5)/viewport;
  vec2 point=(uv-.5)*vec2(2.,-2.)*(viewport/max(viewport-60.,vec2(1.)));
  position=vec3(point+diameter*(qUv-.5),qPos.x<qExtra.z?qPos.x:-qPos.x);
  dab();
 }`,
		geometry: border,
		depthClear: "transparent-premultiplied",
		inputs: { noiseTex: -2, grainTex: -3, pathImage: -4 },
		uniforms: {
			diameter: [diameter, diameter * aspect],
			viewport: [width, height],
			contourGrid: [maskWidth * 7, maskHeight * 7],
		},
		samples: [
			{
				name: "ink",
				width: 3,
				count: 2,
				sample: () =>
					doodleColors({ piece: stamp.piece, brightness: shapes.brightness }),
			},
		],
		clock: () => {
			const twice = stamp.style === 0;
			const { first, second, top, bottom } = shapes;
			return [
				twice ? second : first,
				stamp.style,
				top,
				bottom,
				stamp.sweep,
				stamp.entry,
				first,
				first + (twice ? second : 0),
			];
		},
	});
	const decals = graph.stage({
		vertex: stickerVertex,
		source: stickerSource,
		depthClear: "transparent-replace",
		geometry: stickers,
		inputs: { atlas: -5 },
		uniforms: {},
		samples: [{ name: "tiles", width: 4, count: 96, sample: () => slots }],
		clock: () => stamp.stamp,
	});
	graph.stage({
		source: fragment({
			bytes: blend,
			replace: {
				x_scale_line: "qClock.x",
				y_scale_line: "qClock.x",
				lineAnimationType: "qClock.y",
				scaleStep: "qClock.z",
			},
		}).replace(
			"filterTexture, colorInput, uniAlpha)",
			"filterTexture, colorInput, qClock.w)"
		),
		inputs: {
			inputTexture: 0,
			stickerTexture: decals,
			lineTexture: line,
			filterTexture: -1,
		},
		uniforms: {},
		clock: () => [
			stamp.lineScale,
			stamp.entry,
			(stamp.sweep + 1) * 0.5,
			stamp.filter,
		],
	});
	return ({ time, layout }: { time: DoodleTime; layout: DoodleShapes }) => {
		stamp = time;
		shapes = layout;
	};
}
