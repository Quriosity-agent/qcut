import { blurSize } from "./layer-blur.js";
import { bokehAnimation } from "./bokeh-animation.js";
import { landmarkRectangle } from "./face-rectangle.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Settings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	readFace?: () => FacePropSample | null;
}

interface Light
	extends Pick<Settings, "width" | "height" | "shaders" | "readFace"> {
	graph: LayerGraph;
	at: ReturnType<typeof bokehAnimation>;
}

export function bokehProtection({
	width,
	height,
	readFace,
}: Pick<Settings, "width" | "height" | "readFace">) {
	const sample = readFace?.();
	if (!sample?.points.length) return { opacity: 0 };
	const face = landmarkRectangle({ sample, width, height, compact: false });
	return {
		x: face.x + face.width / 2,
		y: face.y + face.height / 2,
		scaleX: face.width,
		scaleY: face.height,
	};
}

function highlights({ width, height, shaders, readFace, graph, at }: Light) {
	const [glints, sparks] = shaders;
	const plate = graph.place({
		layer: -2,
		pose: () => bokehProtection({ width, height, readFace }),
	});
	const reflection = graph.stage({
		source: fragment({
			bytes: glints,
			replace: { BRIGHT_SPOT_TRESHOLD: "qClock.x" },
		}).replace(
			/uniform\s+int\s+CONV_SIDE\s*;/,
			"\n#define CONV_SIDE int(qClock.y)\n"
		),
		inputs: { inputImageTexture: 0, insTexture: -3, maskTexture: plate },
		uniforms: {
			lightColor: [0.8, 1.3, 1.5, 1],
			exAlpha: 1,
			iResolution: [width / 2, height / 2],
		},
		clock: ({ seconds }) => {
			const { threshold, radius } = at({ seconds });
			return [threshold, radius];
		},
	});
	return graph.stage({
		source: fragment({
			bytes: sparks,
			replace: { alpha: "qClock.x", has_people: "qClock.y" },
		}),
		inputs: { _MainTex: -6, skinTex: -1, inputTex: reflection },
		uniforms: { u_ScreenParams: screenParams({ width, height }) },
		clock: ({ seconds }) => [at({ seconds }).alpha, Number(!!readFace?.())],
	});
}

function focusPlane({
	width,
	height,
	graph,
	bytes,
	layer,
}: Pick<Light, "width" | "height" | "graph"> & {
	bytes: Buffer;
	layer: number;
}) {
	const source = fragment({ bytes }).replace(
		/uniform\s+int\s+GLOWSAMPLE\s*;/,
		"\n#define GLOWSAMPLE int(qClock.x)\n"
	);
	// After the first draw the radius drops to zero, but the half-size pass remains.
	for (const angle of [0, 90]) {
		const size =
			angle === 0 ? blurSize({ width, height, scale: 0.5 }) : { width, height };
		layer = graph.stage({
			...size,
			source,
			inputs: { u_InputTex: layer },
			uniforms: {
				u_Angle: angle,
				u_Steps: 1,
				u_ScreenParams: screenParams(size),
			},
			clock: ({ seconds }) => [seconds === 0 ? 22 : 0],
		});
	}
	return layer;
}

export function bokehGraph({
	width,
	height,
	values,
	script,
	shaders,
	readFace,
}: Settings) {
	if (shaders.length !== 8) throw new Error("Incomplete bokeh material.");
	const graph = layerGraph({ width, height });
	const at = bokehAnimation({ script, values });
	const glints = highlights({ width, height, graph, at, shaders, readFace });
	const [blur, grade, x, y, aperture, vertex] = shaders.slice(2);
	const signal = focusPlane({
		width,
		height,
		graph,
		bytes: blur,
		layer: glints,
	});
	let layer = graph.stage({
		source: fragment({ bytes: grade, replace: { scale: "vec2(qClock.x)" } }),
		inputs: { inputTex: signal, skinTex: -1, filterTex: -5, filter2Tex: -4 },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			filter_alpha: values[2] ?? 0,
		},
		clock: ({ seconds }) => [at({ seconds }).scale],
	});
	const scale = 720 / Math.min(width, height);
	const grid = {
		inputWidth: Math.trunc(width * scale),
		inputHeight: Math.trunc(height * scale),
	};
	for (const bytes of [x, y]) {
		layer = graph.stage({
			source: fragment({ bytes, replace: { blurSize: "qClock.x" } }),
			inputs: { inputImageTexture: layer },
			uniforms: grid,
			clock: ({ seconds }) => [at({ seconds }).spread],
		});
	}
	graph.stage({
		...pairedShaders({
			fragment: aperture,
			vertex,
			replace: { blurSize: "qClock.x" },
		}),
		inputs: { inputImageTexture: layer },
		uniforms: {
			iResolution: [(width * scale) / 2, (height * scale) / 2],
			mysize: 120,
			ins: 0,
		},
		clock: ({ seconds }) => [at({ seconds }).amount],
	});
	compositeLastLayer({ graph });
	return {
		...graph,
		indices: ({ seconds }: { seconds: number }) => [at({ seconds }).index],
	};
}
