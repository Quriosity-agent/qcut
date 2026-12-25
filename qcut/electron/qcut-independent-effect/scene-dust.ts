import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialGlsl, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
export function dustGrid({ width, height }: { width: number; height: number }) {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid dust dimensions.");
	const unit = Math.min(width, height);
	const normalW = Math.floor((width / unit) * 180);
	const normalH = Math.floor((height / unit) * 180);
	// The stored density is a float. Lua promotes it to a double before truncating the draw count.
	const density = Math.fround(0.7);
	const instances = Math.floor(normalW * normalH * density * density);
	if (!Number.isInteger(instances) || instances < 1 || instances > 262144)
		throw new Error("Invalid dust grid.");
	return { normalW, normalH, instances };
}
function dustVertex({ bytes }: { bytes: Buffer }) {
	const source = materialGlsl({ bytes, replace: { progress: "qClock.x" } })
		.replace("#version 300 es", "")
		.replace("layout(location = 2)", "layout(location = 1)")
		.replace(
			"textureLod(maskNoiseTex, _143, 4.0)",
			"dustMask(maskNoiseTex,_143)"
		)
		.replace(
			"uniform mat4 u_MVP;",
			`const float lens=1.73205054;
 mat4 u_MVP=mat4(vec4(lens*u_ScreenParams.y/u_ScreenParams.x,0,0,0),vec4(0,lens,0,0),vec4(0,0,-1.00019979,-.999999881),vec4(0,0,1.53332627,1.7329998));`
		);
	return `#version 410 core
 uniform vec4 qClock;
 vec4 dustMask(sampler2D atlas,vec2 p);
 ${source}
 // The 128px mask wraps at the half-texel seam. Pooled targets are clamp-to-edge.
 vec4 dustMask(sampler2D atlas,vec2 p){
    vec2 weight=clamp(abs(p-.5)*128.-63.5,0.,1.);
    vec4 c=textureLod(atlas,p,4.);
    if(weight.x>0.) c=mix(c,textureLod(atlas,vec2(1.-p.x,p.y),4.),weight.x);
    if(weight.y>0.){
       vec4 edge=textureLod(atlas,vec2(p.x,1.-p.y),4.);
       if(weight.x>0.)edge=mix(edge,textureLod(atlas,1.-p,4.),weight.x);
       c=mix(c,edge,weight.y);
    }
    return c;
 }`;
}
export async function openDust({ ...session }: LayerSession) {
	const {
		width,
		height,
		data,
		values: [speed],
	} = session;
	const graph = layerGraph({ width, height });
	const [crop, flow, mask, particle, x, y, line, noise] =
		materialStages(session);
	const read = layerAnimation({ animation: data.animation });
	const px = read({
		name: "LumiAnimSeqLoadAndCrop_32-effect0#position_1_1#vector",
	});
	const py = read({
		name: "LumiAnimSeqLoadAndCrop_32-effect0#position_1_1#vector",
		axis: 1,
	});
	function field({
		bytes,
		size,
		contrast,
	}: {
		bytes: Buffer;
		size: number;
		contrast: number;
	}) {
		return graph.stage({
			width: size,
			height: size,
			source: fragment({ bytes }),
			inputs: {},
			uniforms: {
				u_Cycle: 300,
				u_ScreenParams: [size, size, 1 + 1 / size, 1 + 1 / size],
				u_Scale: [1, 1],
				u_Complexity: 8,
				u_SubImpact: 0.6,
				u_SubScale: 56,
				u_Contrast: contrast,
			},
		});
	}
	const noiseTex = field({ bytes: flow, size: 256, contrast: 1 });
	const maskNoiseTex = field({ bytes: mask, size: 128, contrast: 0.18 });
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const { normalW, normalH, instances } = dustGrid({ width, height });
	function emit({ first }: { first: boolean }) {
		const progress = read({
			name: "LumiDust_" + (first ? "32" : "33") + "-effect1#progress#number",
		});
		const inputTex = graph.stage({
			source: fragment({ bytes: crop, replace: { u_position: "qClock.xy" } }),
			inputs: { u_seqTexture: 0 },
			uniforms: {
				u_ScreenParams: screen,
				u_scale: first ? [0.5, 0.5] : [1, 1],
				u_seqTexSize: [width, height],
				u_cropType: 1,
				u_edgeType: 3,
				u_opacity: 1,
			},
			clock: (f) => (first ? [px(f) - 0.5, py(f) - 0.5] : [0, 0]),
		});
		const points = Buffer.from(
			new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1])
				.buffer
		);
		const indices = Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer);
		return graph.stage({
			geometry: { points, indices, instances },
			depthClear: "particles",
			vertex: dustVertex({ bytes: first ? line : noise }),
			source: materialGlsl({ bytes: particle }).replace(
				"#version 300 es",
				"#version 410 core"
			),
			// Dissolving particles sample the full frame even on the half-size opening plate.
			inputs: { inputTex, noiseTex, maskNoiseTex, endImg: 0 },
			uniforms: {
				normalW,
				normalH,
				dustNum: 0.7,
				dustSize: 1.1,
				u_ScreenParams: screen,
				mask_line_rot: first ? Math.PI / 2 : 0,
				distorIns: first ? 1 : 2,
				noiseFeather: 0.3,
				u_StartRot_Row1: [1, 0, 0, 0],
				u_StartRot_Row2: [0, 1, 0, 0],
				u_StartRot_Row3: [0, 0, 1, 0],
				u_EndRot_Row1: [1, 0, 0, 0],
				u_EndRot_Row2: [0, 1, 0, 0],
				u_EndRot_Row3: [0, 0, 1, 0],
				startSize: 1,
				endSize: 1,
			},
			clock: (f) => [progress(f) / 100],
		});
	}
	const background = graph.during({
		visible: (f) => f.time < 1.68,
		render: () =>
			gaussianPass({
				graph,
				width,
				height,
				layer: emit({ first: true }),
				x,
				y,
				strength: 10,
				maximum: 10,
				quality: 1,
			}),
	});
	const foreground = graph.during({
		visible: (f) => f.time >= 1.36,
		render: () => emit({ first: false }),
	});
	graph.blend({ background, foreground });
	compositeLastLayer({ graph });
	return openLayerSession({
		...session,
		graph,
		timing: { speed, duration: 3 },
	});
}
