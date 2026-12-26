import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

type SpriteBasis = readonly [number, number, number, number];

function sprite({
	bytes,
	fill,
	over,
	straight,
	rotate,
	basis,
}: {
	bytes: Buffer;
	fill: boolean;
	over: boolean;
	straight: boolean;
	rotate: boolean;
	basis?: SpriteBasis;
}) {
	const source = fragment({
		bytes,
		replace: {
			cok: "qExtra.x",
			_h: "qExtra.x",
			u_color: "qExtra.x",
			hue: "qExtra.x",
			k: "qExtra.x",
		},
	})
		.replace("void main", "void shade")
		.replace(
			"#define uv0 vUv",
			fill ? "#define uv0 vec2(vUv.x,1.-vUv.y)" : "vec2 uv0;"
		);
	return (
		source +
		`
 ${over ? "uniform sampler2D previous;" : ""}
 void main(){
  vec4 bg=${over ? "texture(previous,vUv)" : "vec4(0.)"};
  pixel=bg;
  if(qClock.z<=0.)return;
  ${
		fill
			? ""
			: `
  vec2 delta=vUv-qClock.xy;
  ${rotate ? "delta=mat2(qExtra.y,-qExtra.z/qExtra.w,qExtra.z*qExtra.w,qExtra.y)*delta;" : ""}
  uv0=delta/qClock.zw;
  ${basis ? `uv0=inverse(mat2(${basis.join(",")}))*uv0;` : ""}
  uv0+=.5;
  uv0.y=1.-uv0.y;
  if(any(lessThan(uv0,vec2(0.)))||any(greaterThan(uv0,vec2(1.))))return;`
	}
  shade();
  ${straight ? "pixel=mix(bg,pixel,pixel.a);" : over ? "pixel+=bg*(1.-pixel.a);" : ""}
 }`
	);
}

export function bodySprite({
	graph,
	width,
	height,
	bytes,
	texture,
	previous,
	clock,
	mask,
	maskTexture = "mattingTexture",
	basis,
	rotate = false,
	straight = false,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	texture: number;
	previous: number;
	clock: () => number[];
	mask: "foreground" | "background" | "behind" | "none";
	maskTexture?: "mattingTexture" | "u_Matting";
	rotate?: boolean;
	basis?: SpriteBasis;
	straight?: boolean;
}) {
	const fill = mask === "foreground" || mask === "background";
	const inputs: Record<string, number> = { _MainTex: texture };
	if (previous) inputs.previous = previous;
	if (fill) inputs.u_MattingMaskTex = -1;
	if (mask === "behind") inputs[maskTexture] = -1;
	return graph.stage({
		source: sprite({
			bytes,
			fill,
			over: previous > 0,
			rotate,
			straight,
			basis,
		}),
		inputs,
		uniforms: {
			_alpha: 1,
			_Atlas_InnerTex_ST: [1, 1, 0, 0],
			u_mattingState: Number(mask === "foreground"),
			u_useMattingState: 0,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			fullBlendTexSize: [360, 640],
		},
		clock,
	});
}
