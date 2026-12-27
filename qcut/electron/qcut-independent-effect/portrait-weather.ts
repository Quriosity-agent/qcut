import type { layerAnimation } from "./layer-animation.js";
import {
	type LayerGraph,
	type FrameTime,
	layerShader,
} from "./layer-composition.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { shakeBlur } from "./layer-shake-blur.js";
import { fragment } from "./seek-graph.js";

interface WeatherLayer {
	graph: LayerGraph;
	input: number;
	subject: number;
	shaders: readonly Buffer[];
	crop: (options: {
		index: number;
		dimension: number;
		id: number;
		sourceHeight?: number;
		zoom?: number;
	}) => number;
	values: readonly (number | undefined)[];
}

export function cloudLayers({
	graph,
	input,
	subject,
	crop,
	shaders,
	values,
}: WeatherLayer) {
	const opacity = ({ seconds, duration }: FrameTime) => {
		const remaining =
			(Math.round(duration * 1e6) - Math.round(seconds * 1e6)) / 1e6;
		const fade = 0.25 * Math.min(1, duration / 4);
		return fade > 0 ? Math.max(0, Math.min(1, remaining / fade)) : 0;
	};
	const [, scale = 0, shift = 0, color = 1, brightness = 0] = values;
	function cloud({ index, id, y }: { index: number; id: number; y: number }) {
		const layer = crop({
			index,
			id,
			dimension: 600,
			sourceHeight: 800,
			zoom: 1 + scale,
		});
		const offset = Math.fround(y * (1 + 0.25 * shift) - 0.25 * shift) - 0.5;
		const moved = graph.stage({
			source: layerShader({
				body: `
 uniform sampler2D image;
 uniform float shift;
 void main(){
 float y=vUv.y-shift;
 pixel=texture(image,vec2(vUv.x,y))*step(0.,y)*step(y,1.);
 }`,
			}),
			inputs: { image: layer },
			uniforms: { shift: offset },
		});
		const lit = graph.stage({
			source: fragment({ bytes: shaders[1] }),
			inputs: { u_inputTexture: moved },
			uniforms: { u_intensity: 0.4 * brightness },
		});
		return graph.stage({
			source: fragment({ bytes: shaders[2] }),
			inputs: { u_inputTexture: lit },
			uniforms: { u_intensity: 1 + color },
		});
	}
	const back = cloud({ index: 0, id: 69, y: 0.454375 });
	const behind = graph.blend({ background: input, foreground: back, opacity });
	const subjectLayer = graph.blend({
		background: behind,
		foreground: subject,
	});
	const front = cloud({ index: 1, id: 68, y: 0.49125 });
	graph.blend({ background: subjectLayer, foreground: front, opacity });
}

export function lightningLayers({
	graph,
	input,
	subject,
	crop,
	shaders,
	values,
	read,
	width,
	height,
	time,
}: WeatherLayer & {
	read: ReturnType<typeof layerAnimation>;
	width: number;
	height: number;
	time: (frame: FrameTime) => number;
}) {
	const [primary = 0.5, x = 0.5, y = 0.5] = values;
	const background = graph.blend({
		background: input,
		foreground: crop({ index: 0, id: 208, dimension: 810 }),
		mode: "screen",
	});
	const people = graph.blend({ background, foreground: subject });
	const tone = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_InputTexture: people },
		uniforms: {
			u_oriAlpha: 0,
			u_shadowColor: [0, 0, 0, 1],
			u_middleColor: [0.243918508, 0, 0, 1],
			u_highlightColor: [1, 1, 1, 1],
		},
	});
	const amp = read({ name: "LumiSShake_83-effect1#ampRatio#number" });
	const strength = read({ name: "LumiLayer_83-trs-blend#opacity#number" });
	const light = read({ name: "LumiExposure_136-effect0#exposure#number" });
	const shaken = shakeBlur({
		graph,
		layer: tone,
		width,
		height,
		frequency: 28.6,
		amplitude: (f) => 192 * amp({ time: time(f) }),
	});
	const storm = graph.blend({
		background: people,
		foreground: shaken,
		opacity: (f) => Math.min(1, (2 * y * strength({ time: time(f) })) / 100),
	});
	const clouds = graph.blend({
		background: storm,
		foreground: crop({ index: 1, id: 212, dimension: 540 }),
		opacity: Math.min(1, 2 * x),
	});
	const flash = flightExposure({
		graph,
		bytes: shaders[2],
		layer: clouds,
		exposure: (f) => light({ time: time(f) }),
	});
	graph.blend({
		background: clouds,
		foreground: flash,
		opacity: Math.min(1, primary * 2),
	});
}
