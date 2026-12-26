import {
	projectFacePlane,
	rotate,
	estimateFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

type Placement =
	| { placement: Layout; matte?: never; rest?: never }
	| {
			placement: Layout & { space: "camera" };
			matte: () => boolean;
			rest: [number, number, number];
	  };

export function bodyFacePlane({
	graph,
	width,
	height,
	bytes,
	readFace,
	visible,
	texture,
	previous,
	placement,
	matte,
	rest,
	hue = 1,
	screen = false,
}: Placement & {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	readFace: () => FacePropSample | null;
	visible: () => boolean;
	texture: number;
	previous?: number;
	hue?: number;
	screen?: boolean;
}) {
	const inputs: Record<string, number> = { _MainTex: texture };
	if (previous !== undefined) inputs.video = previous;
	if (matte) inputs.mattingTexture = -1;
	const gl = fragment({
		bytes,
		replace: { _alpha: "1.", u_useMatting: "qExtra.z" },
	})
		.replace("#define uv0 vUv", "vec2 uv0;")
		.replace("void main", "void shade");
	const source =
		gl +
		`
 ${previous !== undefined ? "uniform sampler2D video;" : ""}
 void main(){
 vec4 base=${previous !== undefined ? "texture(video,vUv)" : "vec4(0.)"};pixel=base;
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=${matte ? "1." : "dot(vec3(qExtra.zw,1.),p)"};
 if(depth<=0.||length(qClock.xyz)==0.)return;
 vec2 local=vec2(dot(qClock.xyz,p),dot(vec3(qClock.w,qExtra.xy),p))/depth;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 uv0=vec2(1.,-1.)*local*.5+.5;
 shade();
 ${screen ? "pixel=1.-(1.-base)*(1.-roundEven(255.*clamp(pixel,0.,1.))/255.);" : "pixel+=base*(1.-pixel.a);"}
 }`;
	// The untracked billboard starts under a 60 degree vertical camera, then retains its last capture across detection gaps.
	let held: ReturnType<typeof estimateFaceCamera> = rest
		? {
				axes: rotate({}),
				origin: [
					rest[0],
					rest[1],
					(rest[2] * (32 / 9) * width) / (height * Math.sqrt(3)),
				],
			}
		: null;
	return graph.stage({
		source,
		inputs,
		uniforms: { _Atlas_InnerTex_ST: [1, 1, 0, 0], u_color: hue },
		clock: () => {
			if (!rest && !visible()) return [];
			const sample = readFace();
			const current = sample
				? estimateFaceCamera({ sample, width, height })
				: null;
			if (rest && current) held = current;
			const camera = current ?? held;
			if (!camera || !visible()) return [];
			const { rows } = projectFacePlane({
				width,
				height,
				camera,
				strip: { width: 1, height: 1 },
				placement: { ...placement, stretch: true },
			});
			if (!(rows[8] > 0)) return [];
			const coefficients = rows.slice(0, 8).map((v) => v / rows[8]);
			// A camera-facing plane has constant depth, so its unused perspective term carries the mask gate.
			if (matte) coefficients[6] = Number(!matte());
			return coefficients;
		},
	});
}
