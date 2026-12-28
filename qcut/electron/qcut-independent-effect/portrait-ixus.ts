import { cameraStamp } from "./camera-stamp.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { IXUS } from "./portrait-ixus-preset.js";
import { fragment, nearestPixel } from "./seek-graph.js";

export interface IxusMaterial {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	controller?: Buffer;
}

// Only the first light contributes. The scene disables its back light, hair specular and ambient term.
const relight = layerShader({
	body: `
uniform sampler2D scene, normals, hair, matte;
uniform vec2 unit;
${nearestPixel}
void main(){
 vec4 base=texture(scene,vUv);
 vec2 p=vec2(vUv.x,1.-vUv.y);
 vec3 n=vec3(0.);
 float h=0.;
 for(int row=-1;row<=1;row++){
  for(int col=-1;col<=1;col++){
   vec2 uv=p+unit*vec2(col,row);
   n+=nearestPixel(normals,uv).rgb;
   h+=nearestPixel(hair,uv).r;
  }
 }
 n=normalize(n*(2./9.)-1.);
 h/=9.;
 float alpha=texture(matte,p).r;
 vec3 light=vec3(-.582613885,-.806961179,.0968222022);
 float radiance=.274*pow(max(0.,dot(n,light)),.676398814);
 float amount=radiance*(max(0.,alpha-h)+.5*alpha*h)/1.62573099;
 float v=max(base.r,max(base.g,base.b));
 vec3 raised=v>0.?base.rgb*(1.+.01/v):vec3(.01);
 pixel=vec4(clamp(base.rgb+raised*amount*vec3(.44,.6706,.924),0.,base.a),base.a);
}`,
});

export function ixusGraph({
	width,
	height,
	values,
	shaders,
	controller,
}: IxusMaterial) {
	if (
		!controller ||
		shaders.length !== IXUS.shaders.length ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new Error("Invalid IXUS material.");
	const [
		intensity = IXUS.defaultValue,
		texture = IXUS.secondaryDefault,
		filter = IXUS.extraControls[0].defaultValue,
		sticker = IXUS.extraControls[1].defaultValue,
		blur = IXUS.extraControls[2].defaultValue,
	] = values;
	const [x, y, mix, lut, resize, noise, , lens, date] = shaders;
	const graph = layerGraph({ width, height });
	const short = Math.min(width, height),
		long = Math.max(width, height);
	const inputWidth = (width * 720) / short,
		inputHeight = (height * 720) / short;
	const soft = {
		width: Math.floor(inputWidth),
		height: Math.floor(inputHeight),
		uniforms: { inputWidth, inputHeight, blurSize: intensity * 0.7 },
	};
	const horizontal = graph.stage({
		...soft,
		source: fragment({ bytes: x }),
		inputs: { inputImageTexture: 0 },
	});
	const vertical = graph.stage({
		...soft,
		source: fragment({ bytes: y }),
		inputs: { inputImageTexture: horizontal },
	});
	const glow = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { inputImageTexture: 0, blurImageTexture: vertical },
		uniforms: { intensity: intensity * 0.64 },
	});
	// The skin shader sets its local mask to zero even when hair parsing is active.
	const tone = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { inputTexture: glow, filterBgTexture: -4, filterSkinTexture: -4 },
		uniforms: { skinMaskAlpha: filter * 1.7 },
	});
	const copy = fragment({ bytes: resize });
	const paper = graph.stage({
		source: copy,
		inputs: { inputImageTexture: tone },
		width: Math.floor((width * 800) / short),
		height: Math.floor((height * 800) / short),
		uniforms: {},
	});
	const resampled = graph.stage({
		source: copy,
		inputs: { inputImageTexture: paper },
		uniforms: {},
	});
	const grain = graph.stage({
		source: fragment({ bytes: noise }).replace(
			"#define uv1 vUv",
			"uniform vec2 grainScale;\n#define uv1 ((vUv-.5)*grainScale+.5)"
		),
		inputs: { u_albedo: resampled, u_Paper: -5 },
		uniforms: {
			grainScale: [(3 * width) / long, (-3 * height) / long],
			u_Alpha: texture,
		},
	});
	const lit = graph.stage({
		source: relight,
		inputs: { scene: grain, normals: -1, hair: -2, matte: -3 },
		uniforms: { unit: [4 / width, 4 / height] },
	});
	const source = fragment({ bytes: lens });
	const pass = ({
		layer,
		stepX,
		stepY,
	}: {
		layer: number;
		stepX: number;
		stepY: number;
	}) =>
		graph.stage({
			source,
			inputs: { u_src: layer },
			uniforms: { u_step_x: stepX, u_step_y: stepY, u_intensity: 0.75 * blur },
		});
	const softened = pass({
		layer: pass({ layer: lit, stepX: 1 / inputWidth, stepY: 0 }),
		stepX: 0,
		stepY: 1 / inputHeight,
	});
	cameraStamp({
		graph,
		scene: controller,
		aspect: width / height,
		base: softened,
		texture: -6,
		bytes: date,
		opacity: sticker,
	});
	return graph;
}
