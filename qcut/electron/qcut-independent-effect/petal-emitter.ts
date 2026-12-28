import { particleSprite } from "./particle-sprite.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { eraserResolution } from "./portrait-eraser.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialGlsl } from "./seek-graph.js";

// The material advances the birth window twice per update, then renders the second half.
export function petalWindow({
	number,
	frameRate,
}: {
	number: number;
	frameRate: number;
}) {
	if (
		!Number.isFinite(frameRate) ||
		!(frameRate > 0) ||
		!(number >= 0 && number <= 1)
	)
		throw new RangeError("Invalid petal emitter.");
	const rate = 960 * number * number;
	const perFrame = rate * 0.3;
	const rows = Math.min(
		150,
		Math.ceil((2 * perFrame * (1 + 0.15 * frameRate) + 150) / 150)
	);
	let upper = 0;
	let remaining = 0;
	let state = Array<number>(4).fill(0);
	return {
		rows,
		advance: ({ seconds, change }: { seconds: number; change: number }) => {
			if (change === 1) return state;
			const t = Math.max(0, Math.round(seconds * 1e6) / 1e6);
			const births = Math.max(0.3 - t, 0) * rate;
			if (!change) {
				upper = 2 * births;
				remaining = 0;
				state = [0, 0, 0, 0];
				return state;
			}
			upper += 2 * births;
			remaining = births > 0 ? 27 : Math.max(0, remaining - 1);
			state = [
				Number(remaining > 0),
				(0.2 + t) / 11114.8,
				upper - births,
				upper,
			];
			return state;
		},
	};
}

// A column of 16 RGBA8 texels carries the four vec4 MRTs, preserving each float bit.
// Keep only rows reached by the initial burst and never filter the packed bytes.
const encode = `
vec4 encodeFloat(float value){
 uint bits=floatBitsToUint(value);
 return vec4(uvec4(bits,bits>>8u,bits>>16u,bits>>24u)&255u)/255.;
}`;

const attributes = `
uniform sampler2D qState;
float decodeFloat(vec4 data){
 uvec4 b=uvec4(round(data*255.));
 return uintBitsToFloat(b.x|(b.y<<8u)|(b.z<<16u)|(b.w<<24u));
}
float restore(ivec2 pos,int field){
 return decodeFloat(texelFetch(qState,ivec2(pos.x,pos.y*16+field),0));
}
vec4 readAttribute(ivec2 pos,int slot){
 int i=slot*4;
 return vec4(restore(pos,i),restore(pos,i+1),restore(pos,i+2),restore(pos,i+3));
}`;

function stateShader({ bytes }: { bytes: Buffer }) {
	const update = materialGlsl({
		bytes,
		replace: {
			progress: "qClock.y",
			WINDOW_LEFT: "qClock.z",
			WINDOW_RIGHT: "qClock.w",
		},
	})
		.replace("#version 300 es", "")
		.replace("in vec2 uv0;", "vec2 uv0;")
		.replace(/layout\(location = \d\) out vec4/g, "vec4")
		.replace(/uniform\s+sampler2D attrRT\d_cache;/g, "")
		.replace("texture(attrRT5_cache, uv0)", "vec4(-.2,.1,4.8,1.)")
		.replace(/texture\(attrRT(\d)_cache, uv0\)/g, "readAttribute(cell,$1-1)")
		.replace("void main()", "void advance(ivec2 cell)");
	return layerShader({
		body: `${attributes}
${update}
${encode}
uniform sampler2D qAxis;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 ivec2 cell=ivec2(p.x,p.y/16);
 uv0=vec2(vUv.x,decodeFloat(texelFetch(qAxis,ivec2(cell.y,0),0)));
 advance(cell);
 int slot=(p.y%16)/4;
 vec4 attributeValue=slot==0?color0:slot==1?color1:slot==2?color2:color3;
 pixel=encodeFloat(attributeValue[p.y%4]);
}`,
	});
}

export function petalEmitter({
	graph,
	width,
	height,
	shaders,
	number,
	frameRate,
	background,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	number: number;
	frameRate: number;
	background: number;
}) {
	const { rows, advance } = petalWindow({ number, frameRate });
	let clock: number[] = [];
	const size = eraserResolution({ width, height, ratio: 0.7 });
	const shape = { PARTICLE_ROW_NUM: 150, PARTICLE_COL_NUM: 150 };
	// A 1 ULP change to the interpolated 150×150 UV changes the random seed.
	// The packed rows need a second copy of the rasterized axis.
	const axis = graph.stage({
		width: 150,
		height: 1,
		source: layerShader({
			body: `${encode}
void main(){pixel=encodeFloat(vUv.x);}`,
		}),
		inputs: {},
		uniforms: {},
	});
	const enabledSlot = graph.clockSlots;
	const mask = graph.stage({
		...eraserResolution({ width, height, ratio: 0.5 }),
		enabledSlot,
		clock: () => clock,
		source: layerShader({
			body: "uniform sampler2D mask; void main(){pixel=texture(mask,vec2(vUv.x,1.-vUv.y));}",
		}),
		inputs: { mask: -1 },
		uniforms: {},
	});
	const state = graph.stage({
		width: 150,
		height: rows * 16,
		source: stateShader({ bytes: shaders[15] }),
		enabledSlot,
		history: { qState: { cache: 0, age: 1 } },
		clock: () => clock,
		inputs: {
			emitterMask: mask,
			qAxis: axis,
			u_emitterLayer: background,
			pVeloOverLifeTex: -3,
		},
		uniforms: {
			...shape,
			imageWidth: width,
			imageHeight: height,
			useEmitterMask: 1,
			pVelo: 0.309,
			pVeloRandom: 0.3,
			pSize: 2.5,
			pSizeRandom: 0.14,
			pOpacity: 1,
			pLife: 12.42,
			pLifeRandom: 1.1,
			u_layerRGBUsage: 4,
			turbulence: 0.3,
		},
	});
	const sprite = particleSprite({
		vertex: shaders[18],
		shader: shaders[16],
		bindings: attributes,
		instances: rows * 150,
	});
	const particles = graph.stage({
		...size,
		enabledSlot,
		...sprite,
		depthClear: "particles-premultiplied",
		vertex: sprite.vertex
			.replace(/uniform\s+sampler2D attrRT\d_cache;/g, "")
			.replace(
				/textureLod\(attrRT(\d)_cache, _751, 0.0\)/g,
				"readAttribute(ivec2(gl_InstanceID%150,gl_InstanceID/150),$1-1)"
			)
			.replace("if (_t56.z > 10.0)", "if (_t56.w<.5||_t56.z>10.)"),
		inputs: {
			qState: state,
			kiraTex: -2,
			pOpacityOverLifeTex: -4,
			pSizeOverLifeTex: -4,
		},
		uniforms: {
			...shape,
			u_ScreenParams: screenParams(size),
			u_adjustSize: 0.3,
			emitterTypeId: 3,
			MAX_LIFE: 333444,
		},
	});
	return {
		source: graph.stage({
			source: fragment({ bytes: shaders[17] }),
			inputs: { u_oriTex: background, u_sucaiTex: particles },
			uniforms: {},
		}),
		history: [{ source: state, depth: 1, stride: 1 }],
		update: ({ seconds, change }: { seconds: number; change: number }) => {
			clock = advance({ seconds, change });
		},
	};
}
