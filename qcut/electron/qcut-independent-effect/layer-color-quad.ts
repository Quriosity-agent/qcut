import { layerAnimation } from "./layer-animation.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface QuadSettings {
	graph: LayerGraph;
	width: number;
	height: number;
	screen: number[];
	materials: readonly Buffer[];
	values: readonly (number | undefined)[];
	animation?: Buffer | null;
}
export function colorQuad({
	graph,
	width,
	height,
	screen,
	materials,
	values,
	animation,
}: QuadSettings) {
	const [pack, blur, shadow, round, fill] = materials;
	const channel = layerAnimation({ animation });
	const edge = Math.min(width, height);
	const design = [(1080 * width) / edge, (1080 * height) / edge];
	const scale = design[0] / (design[0] + 20);
	const rad = scale * 10;
	const mask = ({ radius }: { radius: number }) =>
		graph.stage({
			source: fragment({ bytes: round }).replace(
				"#define v_p vUv",
				"#define v_p (vUv*u_ScreenParams.xy)"
			),
			inputs: { u_inputTexture: 0 },
			uniforms: {
				u_ScreenParams: screen,
				u_radius: (radius * edge) / 512,
				u_fade0: -0.1 - (2 * edge) / 512,
				u_fade1: 0,
			},
		});
	const rounded = mask({ radius: 30 });
	const outer = mask({ radius: 33.6 });
	let packed = graph.stage({
		source: fragment({ bytes: pack }),
		inputs: { u_inputTexture: outer },
		uniforms: { u_scale: scale },
	});
	for (const dir of [
		[1, 0],
		[0, 1],
	]) {
		packed = graph.stage({
			source: fragment({ bytes: blur }).replace(
				"#define v_p vUv",
				"#define v_p (vUv*u_ScreenParams.xy*(1080./min(u_ScreenParams.x,u_ScreenParams.y)))"
			),
			inputs: { u_inputTexture: packed },
			uniforms: {
				u_ScreenParams: screen,
				u_dir: dir,
				u_radius: rad,
				u_sigma: rad / 2.5,
				u_step: 1,
			},
		});
	}
	const shade = graph.stage({
		source: fragment({ bytes: shadow }),
		inputs: {
			u_inputTexture: outer,
			u_shadowTexture: packed,
			u_shadowMaskTexture: -1,
		},
		uniforms: {
			u_inputOpacity: 0,
			u_angle: 373,
			u_distance: (5 * edge) / 1080,
			u_screenSize: design,
			u_scale: scale,
			u_color: [0, 0, 0, 1],
			u_opacity: 0.69,
		},
	});
	const scene = graph.stage({
		width: 1,
		height: 1,
		source: fragment({ bytes: fill }),
		inputs: { u_InputTexture: -2 },
		uniforms: {
			u_Color: [1, 0.894117713, 0.403921604],
			u_Opacity: 1,
			u_Alpha: 1,
			u_Reverse: 0,
			u_blendMode: 0,
		},
	});
	// Design units at 1920 × 1080. Each entry contains the center, shadow offset,
	// photo offset and soft-light color. Parent opacity tracks do not fade the photo.
	const positions = [
		[495, 276.25, 7.63366, 6.36125, 0, 1, 0.21176469, 0.73107278],
		[1424.932, 276, 7.63351, 3.81672, 0, 0.84235293, 1, 0.21176469],
		[1425, 797.956, 6.36132, 6.36132, 0, 0.15294117, 0.69107264, 1],
		[496.432, 799.388, 4.16834, 5.08906, -2.19298, 1, 0.81141281, 0.05098039],
	] as const;
	const opacities = positions.map((_, index) =>
		channel({
			name: "LumiLayer_" + (1675 + index) + "-trs-blend#opacity#number",
		})
	);
	const metadata: Record<string, number[]> = {};
	for (const [index, [x, y, dx, dy, shift, ...rgb]] of positions.entries()) {
		metadata["place" + index] = [x / 1920, 1 - y / 1080, dx / 1920, -dy / 1080];
		metadata["tint" + index] = [...rgb, shift / 1920];
	}
	// The four panels never intersect. Share the two masks and one shadow, rounding
	// at the same RGBA8 boundaries as separate layers without allocating 24 targets.
	return graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D base,shade,image;
 uniform vec4 place0,place1,place2,place3;
 uniform vec4 tint0,tint1,tint2,tint3;
 vec4 sampleAt(sampler2D source, vec2 uv){
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  return texture(source,uv);
 }
 vec3 byteColor(vec3 v){return roundEven(clamp(v,0.,1.)*255.)/255.;}
 void main(){
  bool left=vUv.x<.5, upper=vUv.y>.5;
  vec4 rect=upper?(left?place0:place1):(left?place3:place2);
  vec4 tint=upper?(left?tint0:tint1):(left?tint3:tint2);
  float opacity=upper?(left?qClock.x:qClock.y):(left?qClock.w:qClock.z);
  vec2 local=(vUv-rect.xy)/.456+.5;
  float shadow=sampleAt(shade,local-rect.zw).a*.5;
  vec3 matte=byteColor(texture(base,vUv).rgb*(1.-shadow));
  vec4 photo=sampleAt(image,local-vec2(tint.w,0.));
  vec3 b=byteColor(photo.rgb+matte*(1.-photo.a));
  float alpha=sampleAt(image,local).a;
  vec3 a=byteColor(tint.rgb);
  vec3 curve=mix(((16.*b-12.)*b+4.)*b,sqrt(b),step(.25,b));
  vec3 soft=mix(b-(1.-2.*a)*b*(1.-b),b+(2.*a-1.)*(curve-b),step(.5,a));
  pixel=vec4(mix(b,soft,alpha*opacity),1.);
 }`,
		}),
		inputs: { base: scene, shade, image: rounded },
		uniforms: metadata,
		clock: (f) =>
			opacities.map((op) =>
				Math.max(0, Math.min(1, op(f) * 0.01 + 2 * (values[1] ?? 0.5) - 1))
			),
	});
}
