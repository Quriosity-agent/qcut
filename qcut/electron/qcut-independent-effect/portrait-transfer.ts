import { landmarkRectangle } from "./face-rectangle.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import {
	contourIndices,
	contourPass,
	contourTexture,
} from "./panel-contour.js";
import { readEffectAssets } from "./texture-asset.js";
import { cartoonPaint, cartoonOpacity } from "./portrait-transfer-paint.js";
import { decodeBoothArt } from "./face-booth-paint.js";
import { faceLut } from "./face-gloss.js";
import {
	flowTexture,
	type PortraitSample,
} from "./portrait-transfer-stream.js";
import type { PortraitFlowProfile } from "./portrait-transfer-presets.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { crowdSurface, faceGeometry } from "./tint-surface.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

interface Canvas {
	width: number;
	height: number;
}
interface Options {
	profile: PortraitFlowProfile;
	signal?: AbortSignal;
}

export async function portraitAssets({ profile, signal }: Options) {
	const aged = profile.layout === "aged";
	if (
		profile.images.length !== (aged ? 2 : 6) ||
		profile.files.length !== (aged ? 4 : 7)
	)
		return;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [...profile.files, ...profile.images],
	});
	if (!files) return;
	return {
		images: files.slice(profile.files.length),
		contour: aged
			? contourIndices({ bytes: files[1], makeup: true })
			: undefined,
		geometry: aged ? undefined : faceGeometry({ bytes: files[3] }),
	};
}

function transfer({
	graph,
	base,
	slot,
	mask,
	pose,
}: {
	graph: LayerGraph;
	base: number;
	slot: number;
	mask: number;
	pose: () => number[];
}) {
	const color = -1 - slot * 2;
	return graph.stage({
		inputs: { base, color, motion: color - 1, mask },
		uniforms: {},
		samples: [{ name: "pose", width: 3, count: 2, sample: pose }],
		source: layerShader({
			body: `
 uniform vec3 pose[2];
 uniform sampler2D base,color,motion,mask;
 void main(){
  pixel=texture(base,vUv);
  mat2 A=mat2(pose[0].x,pose[1].x,pose[0].y,pose[1].y);
  if(determinant(A)<=0.)return;
  vec2 uv=A*vec2(vUv.x,1.-vUv.y)+vec2(pose[0].z,pose[1].z);
  if(any(greaterThan(abs(uv-.5),vec2(.5))))return;
  float stencil=texture(mask,uv).r;
  vec2 flow=(texture(motion,uv).xy-.5)*(.125*stencil);
  vec2 offset=inverse(A)*flow;
  vec4 generated=texture(color,uv+flow);
  vec4 original=texture(base,vUv+vec2(offset.x,-offset.y));
  pixel=vec4(mix(original.rgb,generated.rgb*original.a,generated.a*stencil),original.a);
 }`,
		}),
	});
}

export function cartoonHead({
	width,
	height,
	points,
	state,
}: Canvas & { points: FacePropSample["points"]; state?: { size?: number } }) {
	if (!points.length) return [-1, -1, 1, 0, 0, 0, 0, 0];
	if (points.length !== 106) throw new RangeError("Incomplete cartoon head.");
	const anchors = [74, 77, 2, 30, 46]
		.map((i) => points[i])
		.filter(({ x, y }) => x >= 0 && x < width && y > 0 && y <= height);
	if (!anchors.length) return [-1, -1, 1, 0, 0, 0, 0, 0];
	const xs = anchors.map((p) => p.x);
	const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
	const distances = xs.map((x) => x - mid);
	const left = distances.reduce((sum, x) => sum - Math.min(x, 0), 0);
	const right = distances.reduce((sum, x) => sum + Math.max(x, 0), 0);
	const centerX =
		left + right === 0
			? mid
			: distances.reduce(
					(sum, x, i) =>
						sum + xs[i] * Math.abs(x) * (x < 0 ? right / left : left / right),
					0
				) /
				(left + right);
	const centerY =
		height - anchors.reduce((sum, p) => sum + p.y, 0) / anchors.length;
	const rect = landmarkRectangle({
		sample: { points },
		width,
		height,
		compact: false,
	});
	const measured = Math.max(rect.width * width, rect.height * height) * 1.5;
	if (!(measured > 0)) throw new RangeError("Degenerate cartoon head.");
	const size =
		state?.size === undefined ? measured : 0.8 * state.size + 0.2 * measured;
	if (state) state.size = size;
	const scale = 1 + 0.5 * Math.max(0, Math.min(0.2, 0.4 - rect.width));
	return [
		centerX,
		centerY,
		scale,
		0,
		Math.min(centerX, 1.1 * size),
		Math.min(width - 1 - centerX, 1.1 * size),
		Math.min(centerY, 1.4 * size),
		Math.min(height - 1 - centerY, 1.3 * size),
	];
}

function cartoonSize({
	graph,
	base,
	clock,
	width,
	height,
}: Canvas & { graph: LayerGraph; base: number; clock: () => number[] }) {
	return graph.stage({
		inputs: { base },
		uniforms: { canvas: [width, height] },
		clock,
		source: layerShader({
			body: `
 uniform sampler2D base;
 uniform vec2 canvas;
 void main(){
   vec2 delta=vUv*canvas-qClock.xy;
   float grow=qClock.z-1.;
   if(grow<=0.){pixel=texture(base,vUv);return;}
   float h=delta.y<0.?qExtra.z:qExtra.w;
   float y=clamp(abs(delta.y)/max(h,.001),0.,1.);
   float w=delta.x<0.?qExtra.x:qExtra.y;
   if(delta.y>=0.)w*=pow(1.-y,.3);
   float x=clamp(abs(delta.x)/max(w,.001),0.,1.);
   float horizontal=(1.-y*y*y)*(1.-x);
   float vertical=(.5+.5*cos(3.14*x))*(1.-y);
   vec2 zoom=min(vec2(horizontal,vertical),vec2(.4))*grow;
   pixel=texture(base,vUv-1.5*zoom*delta/canvas);
 }`,
		}),
	});
}

function isPortraitSample(sample: FacePropSample): sample is PortraitSample {
	return "portraits" in sample && Array.isArray(sample.portraits);
}

export async function openPortraitFlow({
	profile,
	width,
	height,
	signal,
	readFace,
}: Canvas & {
	profile: PortraitFlowProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		portraitAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing verified portrait assets.");
	const pixels = await Promise.all(
		profile.images.map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const graph = layerGraph({ width, height });
	const aged = profile.layout === "aged";
	const count = aged ? 2 : 1;
	const surfaces = [
		...Array.from({ length: 2 * count }, () => flowTexture),
		...(aged
			? Array.from({ length: count }, () => ({ ...contourTexture, height: 1 }))
			: [crowdSurface]),
	];
	const blanks = new Set<number>();
	const same = Buffer.of(0),
		changed = Buffer.of(1);
	const mask = -1 - surfaces.length;
	const grade = ({ base, strength }: { base: number; strength: number }) =>
		graph.stage({
			inputs: { base, palette: mask - 1 },
			uniforms: { strength },
			source: faceLut,
		});
	let current: PortraitSample | null = null;
	const origin = Array<number>(6).fill(0);
	let base = 0;
	for (let slot = 0; slot < count; slot++) {
		base = transfer({
			graph,
			base,
			slot,
			mask,
			pose: () => current?.portraits[slot]?.matrix ?? origin,
		});
	}
	const contours: ReturnType<typeof contourPass>[] = [];
	if (assets.contour) {
		// Both style planes are composited before the authored 311-point shape.
		for (let slot = 0; slot < count; slot++) {
			const contour = contourPass({
				graph,
				width,
				height,
				indices: assets.contour,
				source: base,
				surface: -1 - 2 * count - slot,
				count: 1,
			});
			contours.push(contour);
			base = contour.output;
		}
		grade({ base, strength: 1 });
	}
	const opacity = cartoonOpacity();
	let weights = [0, 0, 0];
	if (!aged) {
		if (!assets.geometry) throw new Error("Missing cartoon makeup surface.");
		const state: { size?: number } = {};
		base = cartoonPaint({
			graph,
			width,
			height,
			geometry: assets.geometry,
			base,
			surface: -3,
			firstArt: mask - 2,
			clock: () => weights,
		});
		cartoonSize({
			graph,
			base: grade({ base, strength: 1 }),
			width,
			height,
			clock: () =>
				cartoonHead({ width, height, points: current?.points ?? [], state }),
		});
	}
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
				...surfaces,
				...profile.images.map(({ width, height }) => ({ width, height })),
			],
		},
		pixels: [...pixels, ...graph.geometry],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			if (sample && !isPortraitSample(sample))
				throw new Error("Missing portrait flow.");
			current = sample;
			weights = opacity({ attributes: current?.attributes, seconds });
			const dynamic =
				current?.portraits.flatMap((p) => [p.color, p.flow]) ?? [];
			if (current?.maskSurface) dynamic[2 * count] = current.maskSurface;
			for (const [slot, pass] of contours.entries()) {
				const contour = current?.portraits[slot]?.contour;
				dynamic[2 * count + slot] = pass.encode({
					sample: contour ? { points: [], contour } : null,
				});
			}
			return [
				graph.timing({ seconds, duration, time: seconds }),
				...surfaces.flatMap(({ width: w, height: h }, i) => {
					if (dynamic[i]) {
						blanks.delete(i);
						return [changed, dynamic[i]];
					}
					if (blanks.has(i)) return [same];
					const data = Buffer.alloc(w * h * 4);
					blanks.add(i);
					return [changed, data];
				}),
			];
		},
	});
}
