import { headSize } from "./effect-head.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";

interface Surface {
	width: number;
	height: number;
}
interface HeadInput {
	base?: number;
	graph: LayerGraph;
	textures: (Surface & { stream: boolean })[];
	width: number;
	height: number;
	feather: number;
}
export function headTexture({
	sample,
	width,
	height,
}: Surface & { sample: FacePropSample | null }) {
	const map = sample?.head;
	const rgba = Buffer.alloc(headSize * headSize * 4);
	if (!map) return { rgba, matrix: [0, 0, 0, 0, 0, 0] };
	const [a, b, c, d, e, f] = map.affine;
	const matrix = [a * width, b * height, c, d * width, e * height, f].map(
		(value) => value / headSize
	);
	for (let i = 0; i < map.alpha.length; i++) rgba[4 * i] = map.alpha[i];
	return { rgba, matrix };
}
export function headCutout({
	base = 0,
	graph,
	textures,
	width,
	height,
	feather,
}: HeadInput) {
	const mask = -textures.push({
		width: headSize,
		height: headSize,
		stream: true,
	});
	let matrix = [0, 0, 0, 0, 0, 0];
	const output = graph.stage({
		inputs: { original: base, mask },
		uniforms: {},
		samples: [{ name: "warp", count: 2, width: 3, sample: () => matrix }],
		source: layerShader({
			body: `
uniform vec3 warp[2];
uniform sampler2D original,mask;
void main(){
 vec3 p=vec3(vUv.x,1.-vUv.y,1.);
 vec2 uv=vec2(dot(warp[0],p),dot(warp[1],p));
 if(any(greaterThan(abs(uv-.5),vec2(.5)))){pixel=vec4(0.);return;}
 // The active material keeps its built-in smoothness when the export only sets maskSmooth.
 float coverage=smoothstep(.15,.35,texture(mask,uv).r);
 const float feather=${feather.toFixed(8)};
 vec2 stepUV=feather/vec2(textureSize(original,0));
 float sum=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)
   sum+=texture(mask,uv+vec2(i,j)*stepUV).r;
 float alpha=roundEven(255.*mix(coverage,sum/9.,feather))/255.;
 pixel=texture(original,vUv)*alpha;
}`,
		}),
	});
	function prepare({ sample }: { sample: FacePropSample | null }) {
		const next = headTexture({ sample, width, height });
		matrix = next.matrix;
		return [Buffer.of(1), next.rgba];
	}
	return { output, prepare };
}

export interface HeadComposition {
	scale: number;
	feather: number;
	spriteScale: number;
}
export function enlargedHead({
	base = 0,
	graph,
	textures,
	width,
	height,
	settings,
}: Omit<HeadInput, "feather"> & { settings: HeadComposition }) {
	const cutout = headCutout({
		base,
		graph,
		textures,
		width,
		height,
		feather: settings.feather,
	});
	let pivot = [0.5, 0.5];
	const output = graph.stage({
		inputs: { original: base, cutout: cutout.output },
		uniforms: {},
		clock: () => pivot,
		source: layerShader({
			body: `
uniform sampler2D original,cutout;
void main(){
 vec2 uv=qClock.xy+(vUv-qClock.xy)/${settings.scale.toFixed(8)};
 vec4 top=texture(cutout,uv);
 pixel=top+texture(original,vUv)*(1.-top.a);
}`,
		}),
	});
	return {
		output,
		clock: () => pivot,
		prepare({ sample }: { sample: FacePropSample | null }) {
			const chin = sample?.points[16];
			pivot = chin ? [chin.x / width, 1 - chin.y / height] : [0.5, 0.5];
			return cutout.prepare({ sample });
		},
	};
}
