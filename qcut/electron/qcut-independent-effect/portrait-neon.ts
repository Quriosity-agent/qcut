import { traceEdge, neonComposite } from "./neon-edge.js";
import { fragment } from "./seek-graph.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { neonMotion, type Neon } from "./portrait-neon-motion.js";

function distortion({
	graph,
	shaders,
	clock,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	clock: () => number[];
}) {
	let previous = 0;
	for (const index of [6, 7]) {
		const source = fragment({
			bytes: shaders[index],
			replace: { u_Time: "qClock.x" },
		}).replace(
			/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/,
			"void main(){ if(qClock.x<0.){gl_FragColor=texture2D(inputImageTexture,vUv);return;}"
		);
		previous = graph.stage({
			source,
			inputs:
				index === 6
					? { inputImageTexture: previous }
					: { inputImageTexture: previous, inputImageTexture3: -1 },
			uniforms: {
				u_OpacityIntensity: 0.451,
				u_HueIntensity: 0.802,
				u_SaturationIntensity: 0.725,
			},
			clock,
		});
	}
	return previous;
}

function cyborgLayer({
	graph,
	shaders,
	width,
	height,
	color,
	clock,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	color: number;
	clock: () => number[];
}) {
	const source = fragment({ bytes: shaders[6] })
		.replace("#define uv0 vUv", "#define uv0 qPlane")
		.replace(
			/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/,
			`
   void main(){
    if(qClock.x<.5){gl_FragColor=vec4(0.);return;}
    vec2 qPlane=((vUv*2.-1.)*16.2569294-qOrigin)/qAxes*vec2(.5,-.5)+.5;
  `
		);
	return graph.stage({
		source: source.replace(
			"void main()",
			"uniform vec2 qOrigin;\nuniform vec2 qAxes;\nvoid main()"
		),
		inputs: { mattingTexture: -1, _MainTex: -3 },
		sourceAlpha: true,
		uniforms: {
			qOrigin: [(-0.27827561 * height) / width, -1.41972113],
			qAxes: [(9.52627945 * height) / width, 13.6832],
			_Atlas_InnerTex_ST: [1, 1, 0, 0],
			u_color: color,
			_alpha: 1,
		},
		clock,
	});
}

export function portraitNeonGraph({
	profile,
	shaders,
	values,
	width,
	height,
	frameRate,
}: {
	profile: Neon;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	width: number;
	height: number;
	frameRate: number;
}) {
	const graph = layerGraph({ width, height });
	const motion = neonMotion({ profile, values, frameRate });
	const glitch = profile.layout === "glitch";
	const opts = { graph, shaders, width, height, color: motion.color };
	const edge = traceEdge({ ...opts, tint: motion.tint });
	const inputs: Record<string, number> = { ...edge, inputImageTexture: 0 };
	if (glitch)
		inputs.inputImageTexture = distortion({
			graph,
			shaders,
			clock: motion.glitch,
		});
	else if (profile.layout === "scan") {
		inputs._MainTex = graph.stage({
			source: fragment({ bytes: shaders[6] }).replace(
				"#define uv0 vUv",
				"#define uv0 vec2(vUv.x,1.-vUv.y)"
			),
			inputs: { u_MattingMaskTex: -1, _MainTex: -3 },
			uniforms: {
				u_mattingState: 1,
				u_useMattingState: 0,
				fullBlendTexSize: [540, 960],
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			},
		});
	} else inputs._MainTex = cyborgLayer({ ...opts, clock: motion.sequence });
	neonComposite({ graph, bytes: shaders[5], inputs, clock: motion.clock });
	return { ...graph, indices: motion.indices, update: motion.update };
}
