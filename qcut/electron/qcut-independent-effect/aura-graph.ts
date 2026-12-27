import { withFeedback } from "./portrait-feedback.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface AuraSettings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	maskWidth: number;
	maskHeight: number;
	noiseWidth: number;
	noiseHeight: number;
}
function validate({
	shaders,
	script,
	maskWidth,
	maskHeight,
	noiseWidth,
	noiseHeight,
	values,
	width,
	height,
}: AuraSettings) {
	if (
		![width, height, maskWidth, maskHeight, noiseWidth, noiseHeight].every(
			(v) => Number.isSafeInteger(v) && v > 0
		) ||
		width < 2 ||
		height < 2
	)
		throw new Error("Invalid aura dimensions.");
	const lua = script.toString("utf8");
	const intensity = values[0] ?? 0.5;
	const scale = Number(
		lua.match(/setFloat\(\s*"range"\s*,\s*(\d+)\s*\*\s*intensity\s*\)/)?.[1]
	);
	if (
		!Number.isFinite(intensity) ||
		intensity < 0 ||
		intensity > 1 ||
		scale !== 7 ||
		!lua.includes("inputImageTextureLast") ||
		!lua.includes("solverTex") ||
		shaders.length !== 3
	)
		throw new Error("Invalid aura template.");
	return intensity * scale;
}
function simulation({
	bytes,
	width,
	height,
}: {
	bytes: Buffer;
	width: number;
	height: number;
}) {
	const solver = fragment({
		bytes,
		replace: { uTime: "qClock.x", range: "qClock.z", speed: "0.015" },
	})
		.replace(/uniform\s+int\s+imageWidth\s*;/, `const int imageWidth=${width};`)
		.replace(
			/uniform\s+int\s+imageHeight\s*;/,
			`const int imageHeight=${height};`
		)
		.replace(/void\s+main\s*\(/, "void simulate(");
	if (
		!solver.includes("void simulate(") ||
		!solver.includes("noiseTex") ||
		!solver.includes("sourceTex1")
	)
		throw new Error("Invalid aura solver.");
	// Missing history resolves to the current input in the worker. Both native half-size targets start black.
	return (
		solver +
		`
void main(){
 if(qClock.y<.5)pixel=vec4(0.);
 else simulate();
}`
	);
}
export function auraGraph(settings: AuraSettings) {
	const { width, height, shaders } = settings;
	const range = validate(settings);
	const { graph, solver, signals } = auraSimulation({
		width,
		height,
		shaders,
		range,
		solverSize: {
			width: Math.floor(width / 2),
			height: Math.floor(height / 2),
		},
	});
	const output = fragment({ bytes: shaders[2] });
	if (!output.includes("solverTex") || !output.includes("bgMask"))
		throw new Error("Invalid aura output.");
	const composite = graph.stage({
		source: output,
		inputs: { inputImageTexture: 0, solverTex: solver, bgMask: -1 },
		uniforms: {},
	});
	// The next motion pass compares against the composite, including the previous plume.
	const history = [composite, ...signals].map((source) => ({
		source,
		depth: 1,
		stride: 1,
	}));
	return withFeedback({ graph, history });
}
export function auraSimulation({
	width,
	height,
	shaders,
	range,
	solverSize,
	warmup = "black",
	motionUniforms = {},
	graph = layerGraph({ width, height }),
	input = 0,
	palette,
}: {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	range: number;
	solverSize: { width: number; height: number };
	warmup?: "black" | "current" | "deferred";
	motionUniforms?: Record<string, number>;
	graph?: ReturnType<typeof layerGraph>;
	input?: number;
	palette?: number;
}) {
	const half = { width: Math.floor(width / 2), height: Math.floor(height / 2) };
	const canvas = { width: 360, height: 640 };
	// Deferred cameras read the input first, then the untouched half of the buffer pair.
	const emptyFrame = { black: 0, current: -1, deferred: 1 }[warmup];
	const motionSource = fragment({ bytes: shaders[0] }).replace(
		/texture2D\s*\(\s*inputImageTextureLast\s*,/,
		"qClock.y*texture2D(inputImageTextureLast,"
	);
	if (
		!motionSource.includes("qClock.y*texture2D") ||
		!motionSource.includes("bgMask")
	)
		throw new Error("Invalid aura motion layer.");
	const motion = graph.stage({
		...canvas,
		source: motionSource,
		inputs: { inputImageTexture: input, bgMask: -1 },
		history: { inputImageTextureLast: { cache: 0, age: 1 } },
		uniforms: motionUniforms,
		clock: ({ time }) => [0, Number(time !== emptyFrame)],
	});
	const solver = graph.stage({
		...canvas,
		source: simulation({ bytes: shaders[1], ...solverSize }),
		inputs: {
			noiseTex: -2,
			...(palette === undefined ? {} : { colorTex: palette }),
		},
		history: {
			sourceTex1: { cache: 1, age: 1 },
			solverTex: { cache: 2, age: 1 },
		},
		uniforms: {},
		clock: ({ seconds, time }) => [
			Math.round(seconds * 1e6) / 1e6,
			Number(time > 0),
			range,
		],
	});
	const signals = [motion, solver].map((layer) =>
		graph.stage({
			...half,
			source: layerShader({
				body: "uniform sampler2D layer;void main(){pixel=texture(layer,vUv);}",
			}),
			inputs: { layer },
			uniforms: {},
		})
	);
	return { graph, signals, solver };
}
