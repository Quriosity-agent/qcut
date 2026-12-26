import { fragment } from "./seek-graph.js";
import { layerGraph } from "./layer-composition.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { contourPasses, shiftedColor, sweepAngle } from "./portrait-contour.js";
import type { PORTRAIT_ARCS } from "./portrait-arc-presets.js";

type Arc = (typeof PORTRAIT_ARCS)[number];
export function arcMotion({
	profile,
	values,
	frameRate,
}: {
	profile: Arc;
	values: readonly (number | undefined)[];
	frameRate: number;
}) {
	const speed = 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
	const hue = values[1] ?? profile.secondaryDefault;
	const beam = sweepAngle({ duration: 2, start: 263.87405 });
	const { fps, strips } = profile.streams[0];
	const duration = strips[0].frames / fps;
	let index = 0,
		visible = false;
	return {
		hue,
		update({ seconds }: { seconds: number }) {
			const time = (seekSeconds({ seconds }) * speed) % (2 + duration);
			if (Math.round(seconds * frameRate) >= 2) beam.update({ time });
			const local =
				((bodyFrameTime({ seconds, frameRate }) * speed) % (duration + 2)) -
				0.2;
			visible = local >= 0 && local < duration;
			index = visible
				? Math.min(strips[0].frames - 1, Math.floor(local * fps))
				: 0;
		},
		indices: () => [index],
		sweep: beam.get,
		active: () => [Number(visible)],
	};
}

export function portraitArcGraph({
	profile,
	values,
	frameRate,
	shaders,
	width,
	height,
}: {
	profile: Arc;
	values: readonly (number | undefined)[];
	frameRate: number;
	shaders: readonly Buffer[];
	width: number;
	height: number;
}) {
	const graph = layerGraph({ width, height });
	const motion = arcMotion({ profile, values, frameRate });
	const { outline, blur } = contourPasses({ graph, shaders, width, height });
	const edge = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { u_edgeTex: outline, u_colorTex: 0 },
		uniforms: { colorOrRamp: 1, lineColor: [1, 0.99999, 0.99999, 1] },
	});
	const glow = blur({
		input: edge,
		radius: 2.3,
		intermediate: { width: 720, height: 1280 },
	});
	const beam = graph.stage({
		source: fragment({
			bytes: shaders[5],
			replace: { radian: "qClock.x", lineAlpha: "qClock.y" },
		}),
		inputs: { u_OriTex: edge, u_BlurTex: glow, mattingTex: -1 },
		uniforms: {
			circleCenter: [0, 0],
			bloomIntensity: 1.54,
			bloomColor: shiftedColor({ rgb: [168, 230, 200], hue: motion.hue }),
		},
		clock: motion.sweep,
	});
	const burst = graph.stage({
		source: fragment({ bytes: shaders[6] }).replace(
			/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/,
			"void main(){if(qClock.x<.5){pixel=vec4(0.);return;}"
		),
		inputs: { mattingTex: -1, _MainTex: -2 },
		uniforms: {
			alphaFactor: 1,
			_h: motion.hue,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			fullBlendTexSize: [720, 1280],
		},
		clock: motion.active,
	});
	graph.stage({
		source: fragment({ bytes: shaders[7] }),
		inputs: { mainTexture: 0, inputTex: burst, inputTex1: beam },
		uniforms: {},
	});
	return { ...graph, indices: motion.indices, update: motion.update };
}
