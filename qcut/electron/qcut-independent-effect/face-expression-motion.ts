import { localTransform, rigTransforms, sceneRig } from "./scene-rig.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { headTexture } from "./head-layer.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { faceSurfaceVertex, type faceGeometry } from "./tint-surface.js";
import {
	cameraProjection,
	projectFacePlane,
	storedFaceCamera,
	type Layout,
	type FacePropSample,
} from "./face-prop-transform.js";
interface Canvas {
	width: number;
	height: number;
}
interface Draw extends Canvas {
	graph: LayerGraph;
	base: number;
}
interface Animation {
	sample: FacePropSample | null;
	seconds: number;
}

export function stickerRig({ bytes, cute }: { bytes: Buffer; cute: boolean }) {
	const nodes = sceneRig({ bytes });
	const head = nodes.get(742);
	if (!head) throw new Error("Missing sticker head transform.");
	const seed = localTransform(head);
	const initial = [0, 4, 8, 1, 5, 9, 2, 6, 10, 12, 13, 14].map(
		(index) => seed[index]
	);
	const models = rigTransforms({
		nodes,
		anchor: 742,
		ids: cute ? [1883] : [1883, 1885],
	});
	const planes: Layout[] = models.map((m) => ({
		offset: [m[12], m[13], m[14]],
		scale: [1, 1],
		stretch: true,
		local: [
			[m[0], m[1], m[2]],
			[m[4], m[5], m[6]],
			[m[8], m[9], m[10]],
		],
	}));
	return { initial, planes };
}

export function expressionPlanes({
	width,
	height,
	sample,
	planes,
}: Canvas & { sample: FacePropSample | null; planes: readonly Layout[] }) {
	if (!sample?.camera) return Array<number>(planes.length * 9).fill(0);
	const camera = storedFaceCamera({ matrix: sample.camera });
	return planes.flatMap(
		(placement) =>
			projectFacePlane({
				width,
				height,
				camera,
				verticalFov: true,
				placement,
				strip: { width: 1, height: 1 },
			}).rows
	);
}

// The scene's Lua advances a fixed tick per rendered frame, independently of media fps.
export function pearlMotion({ width, height }: Canvas) {
	let previous = -1,
		frame = 0,
		blink = -1;
	let target = [0.5, 0.5];
	return ({
		sample,
		seconds,
		eyeBlink,
	}: Animation & { eyeBlink?: boolean }) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid expression time.");
		if (seconds < previous) {
			frame = 0;
			blink = -1;
			target = [0.5, 0.5];
		}
		if (previous !== seconds) frame++;
		previous = seconds;
		// The source listens for a blink action across all face slots. Closed lids alone
		// also occur on newly detected and partly occluded subjects.
		if (blink < 0 && sample && eyeBlink) blink = frame;
		const local = Math.min(0.75, (frame - blink - 1) * 0.11 - 0.1);
		const scale = blink < 0 || local < 0 ? 1 : (local ** 0.3 + 0.3) * 1.57;
		const anchor = sample?.landmarks?.[44];
		if (anchor) target = [anchor.x / width, 1 - anchor.y / height];
		return [(frame * 0.02 - 1) * 3.08 + 1, ...target, scale];
	};
}

export function pearlWaves({
	graph,
	base,
	clock,
}: Draw & { clock: () => number[] }) {
	return graph.stage({
		inputs: { source: base },
		uniforms: {},
		clock,
		source: layerShader({
			body: `
 uniform sampler2D source;
 void main(){
 vec2 uv=vUv+qClock.x;
 float x=.02*sin(uv.x*.12)*.01+.08*sin(uv.x*19.39)*.04;
 float y=.01*sin(uv.y*1.92)*.078+.29*sin(uv.y*.71)*.008+.05*sin(uv.y*36.53)*.06;
 pixel=texture(source,vUv+vec2(x,y));
 }`,
		}),
	});
}

export function pearlTrack({
	graph,
	base,
	clock,
}: Draw & { clock: () => number[] }) {
	return graph.stage({
		inputs: { source: base },
		uniforms: {},
		clock,
		source: layerShader({
			body: `
 uniform sampler2D source;
 void main(){
 float side=clamp(1./qClock.w,.001,1.);
 vec2 center=clamp(qClock.yz,side*.5,1.-side*.5);
 pixel=texture(source,center+(vUv-.5)*side);
 }`,
		}),
	});
}

export function animatedContacts({
	graph,
	base,
	width,
	height,
	eye,
}: Draw & { eye: ReturnType<typeof faceGeometry> }) {
	const top = graph.stage({
		vertex: faceSurfaceVertex,
		geometry: eye,
		depthClear: "transparent-replace",
		inputs: { surface: -1, base, iris: -3, art: -9, mask: -12 },
		uniforms: { canvas: [width, height] },
		source: layerShader({
			body: `
 uniform vec2 canvas;
 uniform sampler2D base,art,mask;
 ${surfaceCoordinates.replace("sampler2D surface;", "sampler2D iris;").replace("texelFetch(surface,", "texelFetch(iris,")}
 vec2 center(int n){
 int i=n*3;
 return vec2(unpackCoord(ivec2(i,0)),canvas.y-unpackCoord(ivec2(i+1,0)));
 }
 void main(){
 vec2 p=gl_FragCoord.xy;
 vec2 a=center(0),b=center(39);
 int id=distance(a,p)<distance(b,p)?0:39;
 vec2 eye=center(id);
 float r=length(center(id+1)-eye);
 if(r<1.||length(b-a)<1.)discard;
 vec2 d=normalize(b-a);
 vec2 uv=.5+(p-eye)*mat2(d,vec2(d.y,-d.x))/(r*4.8);
 vec2 maskUv=vUv*vec2(2.,4.)-vec2(.5,1.75);
 float visible=texture(mask,vec2(maskUv.x,1.-maskUv.y)).a;
 vec4 src=texture(base,p/canvas), color=texture(art,uv);
 pixel=vec4(mix(src.rgb,color.rgb/max(color.a,1.e-6),visible*color.a*.8),src.a);
 }`,
		}),
	});
	return graph.blend({ background: base, foreground: top });
}

// The scene resets both quads in onUpdate, then tracking moves their parent.
// UVs use the prior pose while the output plane includes the new rotation.
export function headPlacement({
	width,
	height,
	previous,
	current,
}: Canvas & { previous: readonly number[]; current: readonly number[] }) {
	const camera = storedFaceCamera({ matrix: current });
	const old = storedFaceCamera({ matrix: previous });
	const [a, b, c] = old.axes;
	const projection = cameraProjection({ width, height, verticalFov: true });
	const { rows } = projectFacePlane({
		width,
		height,
		camera,
		strip: { width: 1, height: 1 },
		verticalFov: true,
		placement: {
			offset: [0, 0, 0],
			scale: [2, 2],
			stretch: true,
			local: [
				[a[0], b[0], c[0]],
				[a[1], b[1], c[1]],
				[a[2], b[2], c[2]],
			],
		},
	});
	const depth = b[2] - old.origin[2];
	return [
		...rows,
		old.origin[0] - b[0],
		old.origin[1] - b[1],
		0,
		projection[0] / depth,
		projection[1] / depth,
		0,
	];
}

export function headHistory({ initial }: { initial: readonly number[] }) {
	let previous = initial;
	let incoming = initial;
	let time = -1;
	return ({
		current,
		seconds,
	}: {
		current?: readonly number[];
		seconds: number;
	}) => {
		if (seconds < time) incoming = initial;
		if (seconds !== time) {
			previous = incoming;
			time = seconds;
		}
		// Hiding the head leaves its node and world transform intact.
		if (current) incoming = current;
		return previous;
	};
}

export function expressionHead({
	graph,
	base,
	width,
	height,
	initial,
}: Draw & { initial: readonly number[] }) {
	const prior = headHistory({ initial });
	let matrix = Array<number>(6).fill(0),
		rows = Array<number>(15).fill(0);
	const output = graph.stage({
		inputs: { base, mask: -6 },
		uniforms: {},
		samples: [
			{ name: "warp", count: 2, width: 3, sample: () => matrix },
			{ name: "plane", count: 5, width: 3, sample: () => rows },
		],
		source: layerShader({
			body: `
 uniform sampler2D base,mask;
 uniform vec3 warp[2],plane[5];
 void main(){
 vec3 ray=vec3(vUv*2.-1.,1.);
 pixel=texture(base,vUv);
 float depth=dot(plane[2],ray);
 if(depth<=0.)return;
 vec2 xy=vec2(dot(plane[0],ray),dot(plane[1],ray))/depth;
 if(any(greaterThan(abs(xy),vec2(40.))))return;
 vec2 p=.5+.5*(xy+plane[3].xy)*plane[4].xy;
 vec3 v=vec3(p.x,1.-p.y,1.);
 vec2 uv=vec2(dot(warp[0],v),dot(warp[1],v));
 float alpha=any(greaterThan(abs(uv-.5),vec2(.5)))?0.:texture(mask,uv).r;
 vec4 fg=texture(base,p)*alpha;
 pixel=fg+pixel*(1.-fg.a);
 }`,
		}),
	});
	function encode({ sample, seconds }: Animation) {
		const texture = headTexture({ sample, width, height });
		matrix = texture.matrix;
		const current = sample?.camera;
		const previous = prior({ current, seconds });
		if (current) {
			rows = headPlacement({ width, height, previous, current });
		} else {
			rows.fill(0);
		}
		return texture.rgba;
	}
	return { output, encode };
}

export function portraitFusion({
	graph,
	source,
	mask,
}: {
	graph: LayerGraph;
	source: number;
	mask: number;
}) {
	let matrix = Array<number>(6).fill(0);
	const output = graph.stage({
		inputs: { base: 0, portrait: source, mask },
		uniforms: {},
		samples: [{ name: "placement", width: 3, count: 2, sample: () => matrix }],
		source: layerShader({
			body: `
 uniform vec3 placement[2];
 uniform sampler2D base,portrait,mask;
 void main(){
  vec3 p=vec3(vUv.x,1.-vUv.y,1.);
  vec2 uv=vec2(dot(placement[0],p),dot(placement[1],p));
  pixel=texture(base,vUv);
  if(any(greaterThan(abs(uv-.5),vec2(.5))))return;
  vec4 color=texture(portrait,uv);
  pixel.rgb=mix(pixel.rgb,color.rgb*pixel.a,color.a*texture(mask,uv).r*.567);
 }`,
		}),
	});
	return {
		output,
		update: ({ affine }: { affine?: number[] }) => {
			matrix = affine ?? Array<number>(6).fill(0);
		},
	};
}
