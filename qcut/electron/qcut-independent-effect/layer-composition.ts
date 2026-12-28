import {
	vectorTracks,
	type VectorLayout,
	type VectorTrack,
} from "./layer-vector-tracks.js";
import type { Geometry } from "./layer-vertex.js";
import type { Stage } from "./seek-graph.js";

// The worker validates both draws and clock slots against the same limit in lumi-passes.h.
const maxLayerSlots = 72;

export interface FrameTime {
	spectrum?: Float32Array;
	seconds: number;
	duration: number;
	time: number;
}
export interface Pose {
	x?: number;
	y?: number;
	scale?: number;
	scaleX?: number;
	scaleY?: number;
	angle?: number;
	pivotX?: number;
	pivotY?: number;
	opacity?: number;
}
interface MeshOptions {
	instances?: number;
	indexBytes?: 4;
	depthWriteIndices?: number;
}
export interface LayerStage extends Stage {
	pointCount?: number;
	clockSlot: number;
	vectorTracks?: VectorLayout[];
	enabledSlot?: number;
	mesh?: MeshOptions & {
		vertices: number;
		indices: number;
	};
}
type Clock = (frame: FrameTime) => readonly number[];
type Blend =
	| "over"
	| "add"
	| "screen"
	| "multiply"
	| "lighten"
	| "darken"
	| "difference"
	| "soft-light";
type Matte = "alpha" | "alpha-inverted" | "luma" | "luma-inverted";
type Fit = "stretch" | "fill" | "fit" | "pixels";
type Edge = "tile" | "rounded-tile" | "mirror" | "clamp" | "empty";

export function layerShader({ body }: { body: string }) {
	return `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform vec4 qClock, qExtra;
${body}`;
}

export function colorToAlpha({
	graph,
	layer,
}: {
	graph: LayerGraph;
	layer: number;
}) {
	return graph.stage({
		inputs: { layer },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D layer;
 void main(){
  vec3 c=texture(layer,vUv).rgb;
  pixel=vec4(c,max(max(c.r,c.g),c.b));
 }
 `,
		}),
	});
}

const layerSampling = `
uniform sampler2D layer;
uniform vec2 canvasSize;
uniform int fit,edge,flipY;
vec4 samplePlaced(){
 if(any(lessThan(abs(qClock.xy),vec2(.0001))))return vec4(0.);
 vec2 p = (vUv-(qClock.zw-.5))-.5;
 float ratio=canvasSize.x/canvasSize.y;
 float s=sin(qExtra.z),c=cos(qExtra.z);
 p.y*=canvasSize.y/canvasSize.x;
 p=mat2(c,s,-s,c)*p;
 p.y*=ratio;
 p=(p/qClock.xy+.5)+(qExtra.xy-.5);
 vec2 size=vec2(textureSize(layer,0));
 float sourceRatio=size.x/size.y;
 if(fit==1||fit==2){
    bool changeX=(fit==1)?sourceRatio>ratio:sourceRatio<ratio;
    if(changeX)p.x=(p.x-.5)*(ratio/sourceRatio)+.5;
    else p.y=(p.y-.5)*(sourceRatio/ratio)+.5;
 }
 if(fit==3)p=(p-.5)*(canvasSize/size)+.5;
 if(edge==0||edge==4)p=fract(p);
 // Adding one first rounds the fractional UV at unit precision before sampling.
 if(edge==4)p=(p+1.)-step(vec2(0.),p);
 if(edge==1)p=abs(mod(p-1.,2.)-1.);
 if(edge==3&&(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))){
    return vec4(0.);
 }
 if(flipY==1)p.y=1.-p.y;
 return texture(layer,p)*qExtra.w;
}`;
const compositing = `
uniform sampler2D background,maskImage;
uniform int blend,matte;
vec4 composite(vec4 top,float opacity){
 vec4 base=texture(background,vUv);
 if(matte>0){
    vec4 mask=texture(maskImage,vUv);
    float weight=matte<3?mask.a:dot(mask.rgb,vec3(.299,.587,.114));
    top*=matte==2||matte==4?1.-weight:weight;
 }
 top*=opacity;
 vec3 a=top.rgb/max(top.a,.00001),b=base.rgb/max(base.a,.00001);
 vec3 color=a;
 if(blend==1)color=a+b;
 if(blend==2)color=1.-(1.-a)*(1.-b);
 if(blend==3)color=a*b;
 if(blend==4)color=max(a,b);
 if(blend==5)color=min(a,b);
 if(blend==6)color=abs(a-b);
 if(blend==7){
    vec3 contrast=mix(((16.*b-12.)*b+4.)*b,sqrt(b),step(.25,b));
    color=mix(b-(1.-2.*a)*b*(1.-b),b+(2.*a-1.)*(contrast-b),step(.5,a));
 }
 vec3 rgb=b*base.a*(1.-top.a) + a*top.a*(1.-base.a) + color*(base.a*top.a);
 return vec4(rgb,top.a+base.a*(1.-top.a));
}`;
const placement = layerShader({
	body: `${layerSampling}
void main(){pixel=samplePlaced();}`,
});
// A material that composites a separate RGBA8 crop has already rounded the foreground.
function placedComposite({ quantize }: { quantize: boolean }) {
	return layerShader({
		body: `${layerSampling}
${compositing}
void main(){pixel=composite(${quantize ? "roundEven(samplePlaced()*255.)/255." : "samplePlaced()"},1.);}`,
	});
}
const combine = layerShader({
	body: `${compositing}
uniform sampler2D foreground;
void main(){
 vec2 p=vUv+qClock.yz;
 vec4 top=texture(foreground,p);
 if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))top=vec4(0.);
 pixel=composite(top,qClock.x);
}`,
});
const edges: Record<Edge, number> = {
	tile: 0,
	mirror: 1,
	clamp: 2,
	empty: 3,
	"rounded-tile": 4,
};
const fits: Record<Fit, number> = { stretch: 0, fill: 1, fit: 2, pixels: 3 };
const blends: Record<Blend, number> = {
	over: 0,
	add: 1,
	screen: 2,
	multiply: 3,
	lighten: 4,
	darken: 5,
	difference: 6,
	"soft-light": 7,
};
const mattes: Record<Matte, number> = {
	alpha: 1,
	"alpha-inverted": 2,
	luma: 3,
	"luma-inverted": 4,
};

interface Backdrop {
	background: number;
	mode?: Blend;
	mask?: { layer: number; mode: Matte };
}
function backdrop({ background, mode = "over", mask }: Backdrop) {
	return {
		inputs: { background, ...(mask ? { maskImage: mask.layer } : {}) },
		uniforms: { blend: blends[mode], matte: mask ? mattes[mask.mode] : 0 },
	};
}

export function poseClock({ pose }: { pose: Pose }) {
	const {
		scale = 1,
		x = 0.5,
		y = 0.5,
		scaleX = scale,
		scaleY = scale,
		angle = 0,
		pivotX = 0.5,
		pivotY = 0.5,
		opacity = 1,
	} = pose;
	return [
		scaleX,
		scaleY,
		x,
		y,
		pivotX,
		pivotY,
		(angle * Math.PI) / 180,
		opacity,
	];
}

export function layerGraph({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const passes: LayerStage[] = [];
	const clocks: Clock[] = [];
	const tracks = vectorTracks();
	const geometry: Buffer[] = [];
	function stage({
		clock = () => [],
		geometry: surface,
		pointCount,
		samples,
		...pass
	}: Stage & {
		clock?: Clock;
		pointCount?: number;
		geometry?: Geometry & MeshOptions;
		samples?: readonly VectorTrack[];
	}) {
		const slot = clocks.length;
		if (slot >= maxLayerSlots) throw new Error("Too many effect passes.");
		for (const ref of Object.values(pass.inputs)) {
			if (!Number.isInteger(ref) || ref > passes.length || ref < -16)
				throw new RangeError("Invalid layer reference.");
		}
		const particles =
			pass.depthClear === "particles" ||
			pass.depthClear === "particles-premultiplied";
		const background = pass.inputs.qParticleBase;
		if (background !== undefined) {
			const base = passes[background - 1];
			if (
				!base ||
				!particles ||
				base.clockSize ||
				(base.width ?? width) !== (pass.width ?? width) ||
				(base.height ?? height) !== (pass.height ?? height)
			) {
				throw new RangeError("Invalid particle background.");
			}
		}
		const stage: LayerStage = { ...pass, clockSlot: slot };
		if (pointCount !== undefined) {
			const pixels = (pass.width ?? width) * (pass.height ?? height);
			if (
				surface ||
				!pass.vertex ||
				pass.sourceAlpha ||
				pass.clockSize ||
				!Number.isSafeInteger(pointCount) ||
				pointCount < 1 ||
				pointCount > pixels ||
				pointCount > 4096 * 4096
			)
				throw new RangeError("Invalid procedural point count.");
			stage.pointCount = pointCount;
		}
		if (
			pass.depthClear !== undefined &&
			(!surface ||
				pass.sourceAlpha ||
				pass.clockSize ||
				(pass.depthClear !== "black" &&
					pass.depthClear !== "transparent" &&
					pass.depthClear !== "transparent-premultiplied" &&
					pass.depthClear !== "transparent-additive" &&
					pass.depthClear !== "transparent-replace" &&
					pass.depthClear !== "transparent-msaa2" &&
					pass.depthClear !== "transparent-msaa4" &&
					!particles))
		)
			throw new RangeError("Invalid depth surface.");
		if (surface) {
			const vertices = surface.points.length / 16;
			const wide = vertices > 65536;
			const indices = surface.indices.length / (wide ? 4 : 2);
			if (
				!stage.vertex ||
				!Number.isInteger(vertices) ||
				vertices < 3 ||
				vertices > 262144 ||
				(wide ? surface.indexBytes !== 4 : surface.indexBytes !== undefined) ||
				!indices ||
				indices % 3 ||
				indices > 1048576
			)
				throw new RangeError("Invalid effect surface.");
			const { instances, depthWriteIndices } = surface;
			if (
				depthWriteIndices !== undefined &&
				(pass.depthClear !== "transparent-replace" ||
					!Number.isSafeInteger(depthWriteIndices) ||
					depthWriteIndices < 3 ||
					depthWriteIndices >= indices ||
					depthWriteIndices % 3 !== 0)
			)
				throw new RangeError("Invalid depth-writing index range.");
			if (particles || instances !== undefined) {
				if (
					!particles ||
					vertices !== 4 ||
					indices !== 6 ||
					instances === undefined ||
					!Number.isSafeInteger(instances) ||
					instances < 1 ||
					instances > 262144
				)
					throw new RangeError("Invalid particle instances.");
				stage.mesh = { vertices, indices, instances };
			} else {
				stage.mesh = wide
					? { vertices, indices, indexBytes: 4 }
					: { vertices, indices };
				if (depthWriteIndices !== undefined)
					stage.mesh.depthWriteIndices = depthWriteIndices;
			}
		}
		if (samples?.length) stage.vectorTracks = tracks.append({ samples });
		if (surface) geometry.push(surface.points, surface.indices);
		clocks.push(clock);
		passes.push(stage);
		return passes.length;
	}
	function place({
		layer,
		fit = "stretch",
		edge = "empty",
		flipY = layer < 0,
		pose = {},
		over,
	}: {
		layer: number;
		over?: Backdrop & { quantize?: boolean };
		fit?: Fit;
		edge?: Edge;
		flipY?: boolean;
		pose?: Pose | ((frame: FrameTime) => Pose);
	}) {
		const behind = over ? backdrop(over) : undefined;
		return stage({
			source: over ? placedComposite({ quantize: !!over.quantize }) : placement,
			inputs: { layer, ...behind?.inputs },
			uniforms: {
				...behind?.uniforms,
				canvasSize: [width, height],
				fit: fits[fit],
				edge: edges[edge],
				flipY: Number(flipY),
			},
			clock: (frame) =>
				poseClock({ pose: typeof pose === "function" ? pose(frame) : pose }),
		});
	}
	function blend({
		background,
		foreground,
		mode = "over",
		offset = [0, 0],
		opacity = 1,
		mask,
	}: Backdrop & {
		foreground: number;
		offset?: readonly [number, number];
		opacity?: number | ((frame: FrameTime) => number);
	}) {
		const { inputs, uniforms } = backdrop({ background, mode, mask });
		return stage({
			source: combine,
			inputs: { foreground, ...inputs },
			uniforms,
			clock: (frame) => [
				typeof opacity === "function" ? opacity(frame) : opacity,
				...offset,
			],
		});
	}
	function adjust({
		background,
		foreground,
		mask,
		invert = false,
		opacity = () => 1,
	}: {
		background: number;
		foreground: number;
		mask?: number;
		invert?: boolean;
		opacity?: (frame: FrameTime) => number;
	}) {
		if (invert && mask === undefined)
			throw new Error("Cannot invert an absent adjustment mask.");
		const coverage =
			mask === undefined
				? "1."
				: invert
					? "1.-texture(maskImage,vUv).a"
					: "texture(maskImage,vUv).a";
		// Adjustment layers interpolate straight colors before applying the new coverage.
		return stage({
			source: layerShader({
				body: `
uniform sampler2D background,foreground,maskImage;
vec4 straight(vec4 c){return vec4(c.rgb/max(c.a,.00001),c.a);}
void main(){
 float amount=qClock.x*(${coverage});
 pixel=mix(straight(texture(background,vUv)),straight(texture(foreground,vUv)),amount);
 pixel.rgb*=pixel.a;
}`,
			}),
			inputs: {
				background,
				foreground,
				...(mask === undefined ? {} : { maskImage: mask }),
			},
			clock: (f) => [opacity(f)],
			uniforms: {},
		});
	}
	function during({
		visible,
		render,
	}: {
		visible: (frame: FrameTime) => boolean;
		render: () => number;
	}) {
		const start = passes.length;
		const layer = render();
		const slot = clocks.length;
		if (slot >= maxLayerSlots || layer !== passes.length || start >= layer)
			throw new RangeError("Invalid timed layer group.");
		const group = passes.slice(start);
		if (group.some((p) => p.enabledSlot !== undefined))
			throw new Error("Nested layer windows are unsupported.");
		for (const pass of group) pass.enabledSlot = slot;
		clocks.push((f) => [Number(visible(f))]);
		return layer;
	}
	function timing(frame: FrameTime) {
		const offset = 32 * clocks.length;
		const data = Buffer.alloc(offset + tracks.bytes);
		for (const [slot, clock] of clocks.entries()) {
			const values = clock(frame);
			if (values.length > 8 || !values.every(Number.isFinite))
				throw new RangeError("Invalid effect layer parameters.");
			for (const [j, value] of values.entries())
				data.writeFloatLE(value, slot * 32 + j * 4);
		}
		tracks.write({ frame, buffer: data, offset });
		return data;
	}
	return {
		passes,
		geometry,
		stage,
		place,
		blend,
		adjust,
		timing,
		during,
		get clockSlots() {
			return clocks.length;
		},
	};
}
export type LayerGraph = ReturnType<typeof layerGraph>;
