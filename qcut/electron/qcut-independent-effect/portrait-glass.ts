import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { layerNumberTracks } from "./layer-number-tracks.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";

import { eraseForeground } from "./portrait-eraser.js";
import { portraitCutout } from "./portrait-cutout.js";
import { glassRefraction } from "./portrait-glass-optics.js";

type Glass = {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	coverage: () => number;
	graph: LayerGraph;
};
export function glassFinished({
	seconds,
	values,
}: {
	seconds: number;
	values: readonly (number | undefined)[];
}) {
	return (
		layerElapsed({ seconds, speed: layerSpeed({ speed: values[1] }) }) >= 2
	);
}
function gradeGlass({
	width,
	height,
	graph,
	shaders,
	channel,
	layer,
}: Pick<Glass, "width" | "height" | "graph" | "shaders"> & {
	channel: ReturnType<typeof layerNumberTracks>;
	layer: number;
}) {
	const black = channel({ name: "LumiExtract_167-effect2#blackField" });
	const white = channel({ name: "LumiExtract_167-effect2#whiteField" });
	const luma = graph.stage({
		source: fragment({
			bytes: shaders[17],
			replace: { u_BlackField: "qClock.x", u_WhiteField: "qClock.y" },
		}),
		inputs: { u_InputTexture: layer },
		uniforms: { u_BlackSoft: 30 / 255, u_WhiteSoft: 9 / 255, u_Reverse: 0 },
		clock: (f) => [black(f) / 255, white(f) / 255],
	});
	const grade = ["brightness", "contrast", "fade", "exposure"].map((k) =>
		channel({ name: "LumiAdjust_167-effect3#" + k })
	);
	const lut = graph.stage({
		source: fragment({
			bytes: shaders[18],
			replace: {
				intensityBrightness: "qClock.x",
				intensityContrast: "qClock.y",
				intensityFade: "qClock.z",
				intensityExposure: "qClock.w",
			},
		}),
		inputs: { combineLut: -4 },
		uniforms: {
			intensityShadow: 0,
			intensityHighlight: 0,
			intensityTemperature: 0,
			intensityTone: 0,
			intensitySaturation: 0,
			intensityLightSensation: 0,
			intensityVibrance: 0,
		},
		clock: (f) => grade.map((t) => t(f)),
	});
	const contrast = graph.stage({
		source: fragment({ bytes: shaders[19] }),
		inputs: { inputImage: luma, lut },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			intensitySharp: 0,
		},
	});
	return graph.stage({
		source: fragment({ bytes: shaders[20] }),
		inputs: {
			pLut1: -5,
			pLut2: -6,
			nLut1: -7,
			nLut2: -8,
			inputImageTexture: contrast,
		},
		uniforms: { ins: 0.5 },
	});
}
export function invisibleGlass(options: Glass) {
	const { graph, width, height, shaders, script, values } = options;
	const channel = layerNumberTracks({ script, speed: values[1] });
	const finish = channel({ name: "LumiLayer_108-trs-blend#opacity" });
	const opacity = channel({ name: "LumiLayer_167-trs-blend#opacity" });
	const background = graph.during({
		visible: (f) => finish(f) < 100,
		render: () => {
			const erased = eraseForeground({
				...options,
				matte: -9,
				quality: 0.1,
				stretch: 0.2,
				softness: 0.3,
			});
			const glass = glassRefraction({
				...options,
				steps: channel({ name: "LumiGlass_167-effect0#blurSteps" }),
				light: channel({ name: "LumiGlass_167-effect0#lightIntensity" }),
			});
			const cutout = portraitCutout({
				graph,
				width,
				height,
				bytes: shaders[13],
				input: glass,
				threshold: 0.401,
				feather: 0.94,
				maskTexture: -9,
				maskAlpha: false,
			});
			const layer = gradeGlass({ ...options, channel, layer: cutout });
			return graph.blend({
				background: erased,
				foreground: layer,
				opacity: (f) => opacity(f) / 100,
			});
		},
	});
	graph.blend({ background, foreground: 0, opacity: (f) => finish(f) / 100 });
	return graph;
}
