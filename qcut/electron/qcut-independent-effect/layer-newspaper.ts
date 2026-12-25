import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { turnPaper } from "./layer-page-turn.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";

type ReverseSide = ({ layer }: { layer: number }) => number;

export function newspaperGraph({
	width,
	height,
	animation,
	stages,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const u_ScreenParams = screenParams({ width, height });
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const read = layerAnimation({ animation });
	function crop({ texture }: { texture: number }) {
		return graph.stage({
			source: fragment({ bytes: stages[1] }),
			inputs: { u_seqTexture: texture },
			uniforms: {
				u_yFlip: 1,
				u_scale: [1, 1],
				u_seqTexSize: [1024, texture === -6 ? 1536 : 1024],
				u_ScreenParams,
				u_cropType: 1,
				u_opacity: 1,
			},
		});
	}
	function halftone({
		layer,
		frequency,
		dotWidth,
	}: {
		layer: number;
		frequency: number;
		dotWidth: number;
	}) {
		// The two native blur passes have zero stride. Only the half-size RGBA8 resolve affects the dots.
		const reduced = graph.stage({
			...half,
			source: layerShader({
				body: "uniform sampler2D image;void main(){pixel=texture(image,vUv);}",
			}),
			inputs: { image: layer },
			uniforms: {},
		});
		return graph.stage({
			// A 449-cell screen with a 94:1 aspect magnifies subpixel interpolation errors.
			vertex: layer === 0 ? topDownQuad : undefined,
			source: fragment({ bytes: stages[2] }),
			inputs: { u_inputTexture: reduced },
			uniforms: {
				u_ScreenParams,
				u_rotationAngle: -30,
				u_dotsRelativeWidth: dotWidth,
				u_dotFreq: frequency,
				u_blackDots: 1,
				u_dotsLighten: 0.1,
				u_ringThickness: 0.5,
				u_ringCount: 6,
				u_ringPhase: 1,
				u_redOffsetY: 0.25,
				u_blueOffsetY: -0.25,
				u_color1: [1, 1, 1],
			},
		});
	}
	function extract({ mask, white }: { mask: number; white: number }) {
		return graph.stage({
			source: fragment({ bytes: stages[3] }),
			inputs: { u_InputTexture: mask },
			uniforms: { u_BlackField: 100 / 255, u_WhiteField: white / 255 },
		});
	}
	function negative({ layer }: { layer: number }) {
		return graph.stage({
			source: fragment({ bytes: stages[4] }),
			inputs: { u_inputTex: layer },
			uniforms: { u_negativeAlpha: 0.99 },
		});
	}
	function edges({ layer }: { layer: number }) {
		return graph.stage({
			source: fragment({ bytes: stages[5] }),
			inputs: { inputImageTexture: layer },
			uniforms: { u_ScreenParams, upperLimit: 1, brightness: 1 },
		});
	}
	function glitch() {
		const u_ScreenParams = screenParams(half);
		const head = graph.stage({
			...half,
			source: fragment({ bytes: stages[6] }),
			inputs: { inputImageTexture: 0, lutImageTexture: -1 },
			uniforms: { u_ScreenParams, filterIntensity: 1.2, lowQuality: 0.8 },
		});
		const line = graph.stage({
			...half,
			source: fragment({ bytes: stages[7] }),
			inputs: { inputImageTexture: head },
			uniforms: { u_ScreenParams },
		});
		const edge = graph.stage({
			...half,
			source: fragment({ bytes: stages[8] }),
			inputs: { inputImageTexture: head, blurImageTexture: line },
			uniforms: {
				u_ScreenParams,
				sharpenSize: 5,
				sharpenIntensity: 0.01,
				destruction: 1,
			},
		});
		const grain = graph.stage({
			...half,
			source: fragment({ bytes: stages[9] }),
			inputs: { inputImageTexture: edge },
			uniforms: { u_ScreenParams, destruction: 1, moireNoise: 1, moireSize: 1 },
		});
		// The downstream diffusion weight is zero, so upsample the grain directly.
		return graph.stage({
			source: fragment({ bytes: stages[10] }),
			inputs: { inputImageTexture: grain },
			uniforms: {},
		});
	}
	function fold({
		layer,
		mask,
		id,
		reverse,
	}: {
		layer: number;
		mask: number;
		id: number;
		reverse: ReverseSide;
	}) {
		// The four grayscale masks are opaque. Threshold and matte can share one draw.
		const back = graph.stage({
			source: layerShader({
				body: "uniform sampler2D image,matte;void main(){pixel=texture(image,vUv)*step(.5,texture(matte,vUv).r);}",
			}),
			inputs: { image: layer, matte: mask },
			uniforms: {},
		});
		const name = "LumiPageTurn_" + id + "-effect0#inFoldPosition#vector",
			x = read({ name }),
			y = read({ name, axis: 1 });
		return turnPaper({
			graph,
			bytes: stages[0],
			front: reverse({ layer: back }),
			back,
			corner: [0, 1],
			radius: 0,
			fold: (f) => [x(f), y(f)],
		});
	}
	function sheet({
		layer,
		mask,
		under,
		id,
		reverse,
		flipUnder = false,
		until = 0,
		white = 235,
	}: {
		layer: number;
		mask: number;
		under: number;
		id: number;
		reverse: ReverseSide;
		flipUnder?: boolean;
		until?: number;
		white?: number;
	}) {
		const cut = graph.stage({
			source: layerShader({
				body: `
    uniform sampler2D cover,matte,under;
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      vec4 top=texelFetch(cover,p,0)*(1.-texelFetch(matte,p,0).r);
      ${flipUnder ? "p.y=textureSize(under,0).y-1-p.y;" : ""}
      pixel=top+texelFetch(under,p,0)*(1.-top.a);
    }`,
			}),
			inputs: { cover: layer, matte: mask, under },
			uniforms: {},
		});
		const torn = graph.blend({
			background: cut,
			foreground: extract({ mask, white }),
		});
		// The overlay disappears before each fold starts. Keep the intermediate RGBA8 rounding.
		const page = fold({ layer, mask, id, reverse });
		return graph.stage({
			inputs: { torn, page, layer },
			source: layerShader({
				body: `
  uniform sampler2D torn,page,layer;
  void main(){
    vec4 top=texture(page,vUv);
    pixel=top+texture(torn,vUv)*(1.-top.a);
    if(qClock.x>0.){
      vec4 cover=texture(layer,vUv);
      pixel=cover+roundEven(pixel*255.)/255.*(1.-cover.a);
    }
  }`,
			}),
			uniforms: {},
			clock: (f) => [Number(f.time < until)],
		});
	}
	const first = sheet({
		layer: crop({ texture: -2 }),
		mask: crop({ texture: -3 }),
		id: 1511,
		flipUnder: true,
		under: halftone({ layer: 0, frequency: 449, dotWidth: 94 }),
		reverse: ({ layer }) => halftone({ layer, frequency: 149, dotWidth: 1 }),
	});
	// The reverse ramp combines in straight color, blends the original by the new coverage, then premultiplies again.
	const gray = graph.stage({
		source: layerShader({
			body: `uniform sampler2D image;
  void main(){
    vec4 c=texture(image,vUv);
    vec3 straight=c.rgb/max(c.a,.001);
    float phase=(straight.r+straight.g+straight.b)/3.;
    vec4 reversed=mix(vec4(straight,c.a),vec4(vec3(1.-phase),1.),c.a);
    pixel=vec4(reversed.rgb*reversed.a,reversed.a)+c*(1.-reversed.a);
    pixel.rgb*=pixel.a;
  }`,
		}),
		inputs: { image: 0 },
		uniforms: {},
	});
	const second = sheet({
		layer: first,
		mask: crop({ texture: -4 }),
		id: 1559,
		under: gray,
		reverse: negative,
		until: 1 / 3,
	});
	const third = sheet({
		layer: second,
		mask: crop({ texture: -5 }),
		id: 1661,
		under: glitch(),
		reverse: edges,
		until: 5 / 6,
		white: 249,
	});
	const zoom = read({ name: "LumiLayer_1717-trs-blend#p0_scale#vector" });
	const pose = (f: FrameTime) => ({ scale: zoom(f) / 100 });
	const mask = crop({ texture: -6 });
	const cut = graph.place({
		layer: third,
		pose,
		over: {
			background: 0,
			mask: {
				layer: graph.place({ layer: mask, pose }),
				mode: "luma-inverted",
			},
		},
	});
	const torn = graph.place({
		layer: extract({ mask, white: 235 }),
		pose,
		over: { background: cut },
	});
	const page = fold({ layer: third, mask, id: 1717, reverse: negative });
	const result = graph.place({ layer: page, pose, over: { background: torn } });
	graph.stage(sourceOverStage({ layer: result }));
	return graph;
}
export function openNewspaper(session: LayerSession) {
	return openLayerSession({
		...session,
		graph: newspaperGraph({
			...session,
			stages: materialStages(session),
			animation: session.data.animation,
		}),
		timing: { speed: session.values[0] },
	});
}
