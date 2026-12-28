import { pupilLayer, type pupilGeometry } from "./face-pupil.js";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { prepareIndexedPalette } from "./palette-texture.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import {
	faceSurfaceVertex,
	faceSlots,
	vertexCount,
	type faceGeometry,
} from "./tint-surface.js";
import { actionStride } from "./liquify-assets.js";
interface Dimensions {
	width: number;
	height: number;
}
interface Tile extends Dimensions {
	y: number;
}
function makeupTiles({ images }: { images: readonly Dimensions[] }) {
	if (images.length < 11) throw new RangeError("Missing booth art.");
	let width = 0,
		height = 0;
	const tiles = images.slice(1, 9).map(({ width: w, height: h }) => {
		const y = height;
		height += h;
		width = Math.max(width, w);
		return { width: w, height: h, y };
	});
	if (width < 1 || width > 2048 || height < 1 || height > 4096)
		throw new RangeError("Invalid makeup atlas.");
	return { width, height, tiles };
}
export function boothPixels({
	images,
	pixels,
}: {
	images: readonly Dimensions[];
	pixels: Buffer[];
}) {
	const { width, height, tiles } = makeupTiles({ images });
	const atlas = Buffer.alloc(width * height * 4);
	for (const [i, tile] of tiles.entries()) {
		const art = pixels[i + 1],
			stride = tile.width * 4;
		if (art.length !== tile.height * stride)
			throw new Error("Incorrect booth artwork size.");
		for (let j = 0; j < tile.height; j++)
			art.copy(atlas, (tile.y + j) * width * 4, j * stride, (j + 1) * stride);
	}
	return {
		textures: [images[0], { width, height }, ...images.slice(9)].map(
			({ width, height }) => ({ width, height })
		),
		pixels: [pixels[0], atlas, ...pixels.slice(9)],
	};
}

export function boothDistortion({
	actions,
	distortion,
}: {
	actions: Float32Array;
	distortion: number;
}) {
	const result = actions.slice();
	for (let i = actionStride - 1; i < result.length; i += actionStride)
		result[i] *= distortion;
	return result;
}
export function boothContour({
	buffer,
	distortion,
}: {
	buffer: Buffer;
	distortion: number;
}) {
	if (buffer.length % 16) throw new Error("Invalid contour buffer.");
	if (distortion === 1) return buffer;
	const output = Buffer.from(buffer);
	for (let i = 0; i < output.length; i += 16) {
		for (const axis of [0, 4]) {
			const from = buffer.readFloatLE(i + 8 + axis) * 2 - 1;
			const to = buffer.readFloatLE(i + axis);
			output.writeFloatLE(from + (to - from) * distortion, i + axis);
		}
	}
	return output;
}
function tileSampler({ tile, index }: { tile: Tile; index: number }) {
	const { width, height, y } = tile;
	return `vec4 art${index}(vec2 uv) {
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
 vec2 size=vec2(${width}.,${height}.);
 vec2 p=clamp(uv*size,vec2(.5),size-.5)+vec2(0.,${y}.);
 return texture(atlas,p/vec2(textureSize(atlas,0)));
 }`;
}
export const makeupBlendShader = `
uniform sampler2D base,atlas;
uniform float opacity;
uniform vec2 canvas;
void applyArt(vec4 art,float gain,int mode){
 float weight=art.a*opacity*gain;
 vec3 a=clamp(pixel.rgb/max(pixel.a,1e-6),0.,1.);
 vec3 b=clamp(art.rgb/max(art.a,1e-6),0.,1.);
 vec3 blend=a*b;
 if(mode==1){
 vec3 w=2.*b-1.;
 blend=a+w*mix(a-a*a,sqrt(a)-a,step(vec3(0.),w));
 }else if(mode==2)blend=a+(1.-a)*b;
 else if(mode==3)blend=b;
 pixel.a+=weight*(1.-pixel.a);
 pixel.rgb=pixel.a*mix(a,blend,weight);
 pixel=round(pixel*255.)/255.;
}
`;
function eyePaint({ layeredBlush }: { layeredBlush: boolean }) {
	return `
 vec2 eyelids=(vUv-vec2(.275,.44))/vec2(.45,.23);
 eyelids.y=1.-eyelids.y;
 applyArt(art2(eyelids),1.,0);
 applyArt(art3(eyelids),1.,${layeredBlush ? 2 : 0});
 applyArt(art4(eyelids),1.,0);
`;
}
function facePaint({ layeredBlush }: { layeredBlush: boolean }) {
	// The last slot holds either a second cheek layer or lip gloss.
	const cheeks = layeredBlush
		? "applyArt(art1(uv),1.,1);applyArt(art0(uv),1.,3);applyArt(art7(uv),1.,0);"
		: "applyArt(art0(uv),1.,0);applyArt(art1(uv),1.,1);";
	return `
 vec2 uv=vec2(vUv.x,1.-vUv.y);
 ${cheeks}
 vec2 lips=(vUv-vec2(.385,.255))/vec2(.23,.115);
 lips.y=1.-lips.y;
 applyArt(mix(art5(lips),art6(lips),opened),1.,0);
 ${layeredBlush ? "" : "applyArt(art7(lips),1.,2);"}
`;
}
// The 248-point mesh has separate upper and lower lip seams. Match the
// hysteresis used by mouth_state.py, with one state per detected face.
export function mouthChoice({
	surface,
	previous,
	slot,
}: {
	surface: Buffer;
	previous: boolean;
	slot: number;
}) {
	if (
		surface.length !== vertexCount * faceSlots * 8 ||
		slot < 0 ||
		slot >= faceSlots ||
		!Number.isInteger(slot)
	)
		throw new RangeError("Invalid booth face packet.");
	const offset = slot * vertexCount * 8;
	function distance({ i, j }: { i: number; j: number }) {
		const a = offset + i * 8,
			b = offset + j * 8;
		return Math.hypot(
			surface.readFloatLE(a) - surface.readFloatLE(b),
			surface.readFloatLE(a + 4) - surface.readFloatLE(b + 4)
		);
	}
	const thick =
		(distance({ i: 209, j: 192 }) + distance({ i: 225, j: 240 })) / 2;
	if (!thick) return true;
	return distance({ i: 209, j: 225 }) > thick * (previous ? 0.15 : 0.25);
}
const vertex = faceSurfaceVertex
	.replace("out vec2 vUv;", "out vec2 vUv; flat out int faceIndex;")
	.replace("vUv=uv;", `vUv=uv;faceIndex=gl_VertexID/${vertexCount};`);
type Geometry = ReturnType<typeof faceGeometry>;
export function boothPaint({
	graph,
	width,
	height,
	images,
	opacity,
	eye,
	mask,
	pupil,
}: {
	graph: LayerGraph;
	images: readonly Dimensions[];
	opacity: number;
	eye: Geometry;
	mask: Geometry;
	pupil: ReturnType<typeof pupilGeometry>;
} & Dimensions) {
	const source = pupilLayer({
		graph,
		width,
		height,
		geometry: pupil,
		base: 0,
		eyes: -1,
		pupils: -9,
		art: -12,
		mask: -13,
		opacity,
	});
	return makeupAtlasLayer({
		graph,
		width,
		height,
		images,
		opacity,
		eye,
		mask,
		source,
		atlas: -11,
	});
}

export function makeupAtlasLayer({
	graph,
	width,
	height,
	images,
	opacity,
	eye,
	mask,
	source,
	atlas,
	layeredBlush = false,
}: {
	graph: LayerGraph;
	images: readonly Dimensions[];
	opacity: number;
	eye: Geometry;
	mask: Geometry;
	source: number;
	atlas: number;
	layeredBlush?: boolean;
} & Dimensions) {
	let base = source;
	const { tiles } = makeupTiles({ images });
	const functions = tiles
		.map((tile, index) => tileSampler({ tile, index }))
		.join("\n");
	const opened = Array<boolean>(faceSlots).fill(true);
	for (const eyes of [true, false]) {
		const top = graph.stage({
			vertex: eyes ? faceSurfaceVertex : vertex,
			clock: eyes ? undefined : () => opened.map(Number),
			geometry: eyes ? eye : mask,
			depthClear: "transparent-replace",
			inputs: { base, surface: eyes ? -1 : -2, atlas },
			uniforms: { canvas: [width, height], opacity },
			source: layerShader({
				body: `${makeupBlendShader}
 ${functions}
 ${eyes ? "" : "flat in int faceIndex;"}
 void main(){
 pixel=texture(base,gl_FragCoord.xy/canvas);
 ${eyes ? "" : "float opened=faceIndex<4?qClock[faceIndex]:qExtra.x;"}
 ${eyes ? eyePaint({ layeredBlush }) : facePaint({ layeredBlush })}
 }`,
			}),
		});
		base = graph.stage({
			inputs: { base, top },
			uniforms: {},
			source: layerShader({
				body: `
 uniform sampler2D base,top;
 void main(){
 pixel=texture(top,vUv);
 if(pixel.a==0.)pixel=texture(base,vUv);
 }
 `,
			}),
		});
	}
	return {
		base,
		update({ surface }: { surface?: Buffer }) {
			if (!surface) {
				opened.fill(true);
				return;
			}
			for (let slot = 0; slot < faceSlots; slot++)
				opened[slot] = mouthChoice({ surface, slot, previous: opened[slot] });
		},
	};
}

export async function decodeBoothArt({
	bytes,
	image,
	signal,
}: {
	bytes: Buffer;
	image: Dimensions;
	signal: AbortSignal;
}) {
	const { width, height } = image;
	signal.throwIfAborted();
	if (bytes[25] === 6)
		return decodeLayerPng({ png: bytes, width, height, signal });
	const decoded = await loadImage(
		bytes[25] === 3 ? prepareIndexedPalette({ png: bytes }) : bytes
	);
	signal.throwIfAborted();
	if (decoded.width !== width || decoded.height !== height)
		throw new Error("Invalid photo booth image dimensions.");
	const canvas = createCanvas(width, height);
	canvas.getContext("2d").drawImage(decoded, 0, 0);
	return Buffer.from(canvas.data());
}
