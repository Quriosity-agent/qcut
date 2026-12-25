import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { fragment, materialStages } from "./seek-graph.js";
import {
	layerElapsed,
	layerSpeed,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";

const cycle = 3.9;
// The remainder puts 11.7 s at the end of the previous lap. Keep its precision
// between boundaries, where rounding can flip a keyframe or texture sample.
function localTime({ elapsed }: { elapsed: number }) {
	return elapsed === Math.round(elapsed / cycle) * cycle ? 0 : elapsed % cycle;
}
export function heartPlateClock({
	frameRate,
	speed,
	track,
}: {
	frameRate: number;
	speed?: number;
	track: ({ time }: Pick<FrameTime, "time">) => number;
}) {
	const rate = layerSpeed({ speed });
	const index = ({ time }: Pick<FrameTime, "time">) =>
		Math.floor(track({ time }) * 30);
	const elapsedAt = ({ seconds }: Pick<FrameTime, "seconds">) =>
		layerElapsed({ seconds, speed: rate });
	return (frame: FrameTime) => {
		const elapsed = elapsedAt(frame);
		if (elapsed < cycle) return Math.max(0, index(frame) - 1);
		// Fixed-seek video has a one-frame delay unless the loop includes its frame zero.
		// Reconstruct the first displayed sample of the current lap for random access.
		const start = Math.round((elapsed - frame.time) / cycle) * cycle;
		const near = Math.floor((start * frameRate) / rate);
		const before = elapsedAt({ seconds: near / frameRate });
		const first =
			before >= start ? before : elapsedAt({ seconds: (near + 1) / frameRate });
		const delay = Number(index({ time: first - start }) !== 0);
		return Math.max(0, index(frame) - delay);
	};
}
export function heartSweepPlan({
	width,
	height,
	frameRate,
	data,
	values,
}: Pick<LayerSession, "width" | "height" | "frameRate" | "data" | "values">) {
	const graph = layerGraph({ width, height });
	const steps = materialStages({ data });
	if (steps.length !== 16) throw new Error("Incomplete heart sweep materials.");
	const [transform, filter, blend] = steps;
	const [gradient, clip, x, y, star, copy, finish] = steps.slice(9);
	const [
		luminance,
		soft,
		rotate,
		speed,
		filterStrength,
		intensity,
		size,
		background,
	] = values;
	const channel = layerAnimation(data);
	const pos = ({ axis }: { axis: number }) =>
		channel({ name: "AE_Transform_80-trs#p0_position#vector", axis });
	const left = pos({ axis: 0 }),
		top = pos({ axis: 1 });
	const brightness = channel({ name: "S_Glow_84-effect0#brightness#number" });
	const aperture = channel({ name: "HeartBlur#Iris Scale#number" });
	const exposure = channel({
		name: "Exposure_Root_88-effect0#exposure#number",
	});
	const plate = channel({
		name: "LumiAnimSeqLoader_168-effect0#videoTime#number",
	});
	const fade = ({ duration, seconds }: FrameTime) =>
		Math.min(1, Math.max(0, (Math.max(3, duration) - seconds - 0.1) / 0.3));
	const filterWeight = (frame: FrameTime) =>
		filterStrength === undefined ? 1 : fade(frame) * filterStrength;
	const zoom = graph.stage({
		source: fragment({ bytes: transform }).replace(
			"#define uv0 vUv",
			"#define uv0 (vUv-qClock.xy)"
		),
		inputs: { inputTex: 0 },
		uniforms: { mirrorEdge: 1, alpha: 1 },
		clock: (frame) => {
			const strength =
				intensity === undefined ? 1 : 4 * intensity * fade(frame);
			const x = Math.fround(540 + (Math.fround(left(frame)) - 540) * strength);
			const y = Math.fround(960 + (Math.fround(top(frame)) - 960) * strength);
			return [(x - 540) / 1080, (960 - y) / 1920];
		},
	});
	const apply = ({
		base,
		layer,
		mode,
	}: {
		base: number;
		layer: number;
		mode: number;
	}) =>
		graph.stage({
			source: fragment({ bytes: blend }),
			inputs: {
				u_BaseTexure: base,
				u_SourceTexture: layer,
				inputImageTexture: 0,
			},
			uniforms: { u_NeedBlend: 1, u_BlendMode: mode },
		});
	const lut = graph.stage({
		source: fragment({ bytes: filter })
			.replace("uniAlpha<", "qClock.x<")
			.replace("curColor,uniAlpha)", "curColor,qClock.x)"),
		inputs: { inputImageTexture: zoom, inputImageTexture2: -1 },
		uniforms: { flipY: 0 },
		clock: (f) => [filterWeight(f)],
	});
	const toned = apply({ base: zoom, layer: lut, mode: 24 });
	const w = Math.min(width, 180);
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: toned,
		materials: steps.slice(3, 9),
		size: { width: w, height: Math.max(1, Math.floor((w * height) / width)) },
		spread: 0.12,
		quality: 50,
		mirror: true,
		threshold: 0.63,
		channels: [1.81, 1.81, 1.81, 1],
		verticalChannels: [0.17, 0.17, 0.17, 1],
		sobel: true,
		brightness: (f) =>
			brightness(f) * (soft === undefined ? 1 : 1.5 * soft * fade(f)),
	});
	const lit = apply({ base: toned, layer: glow, mode: 0 });
	const ramp = graph.stage({
		source: fragment({ bytes: gradient, replace: { u_opacity: "qClock.x" } }),
		inputs: { u_InputTex: lit },
		uniforms: { u_angle: rotate === undefined ? 225 : 360 * rotate },
		clock: (f) => [filterWeight(f)],
	});
	const mixed = apply({ base: lit, layer: ramp, mode: 4 });
	const overlay = ({ base, crop }: { base: number; crop: number }) =>
		graph.stage({
			source: fragment({ bytes: clip, replace: { u_opacity: "qClock.x" } }),
			inputs: { u_inputTexture: base, u_videoTex: crop ? -4 : -2 },
			uniforms: {
				u_convertAlpha: 0,
				u_videoSize: [540, 960],
				u_cropType: crop,
				u_ScreenParams: screenParams({ width, height }),
			},
			clock: (f) => [
				crop
					? background === undefined
						? 1
						: background * fade(f)
					: filterWeight(f),
			],
		});
	const corner = apply({
		base: mixed,
		layer: overlay({ base: mixed, crop: 0 }),
		mode: 2,
	});
	const shimmer = apply({
		base: corner,
		layer: overlay({ base: corner, crop: 1 }),
		mode: 12,
	});
	const iris = (frame: FrameTime) =>
		Math.max(
			0,
			(aperture(frame) / 6) * (size === undefined ? 1 : size * fade(frame))
		);
	const uniforms = {
		inputWidth: Math.floor((720 * width) / Math.min(width, height)),
		inputHeight: Math.floor((720 * height) / Math.min(width, height)),
	};
	function soften({ layer, bytes }: { layer: number; bytes: Buffer }) {
		return graph.stage({
			source: fragment({ bytes, replace: { blurSize: "qClock.x" } }),
			inputs: { inputImageTexture: layer },
			uniforms,
			clock: (f) => [Math.sqrt(iris(f)) * 0.32],
		});
	}
	const horizontal = soften({ layer: shimmer, bytes: x });
	const vertical = soften({ layer: horizontal, bytes: y });
	// The heart kernel alone renders at 70% when the iris opens past three quarters.
	const bokeh = graph.stage({
		source: fragment({
			bytes: star,
			replace: { heartIns: "qClock.x" },
		}).replace("uv0,radius,blurSize,", "uv0,radius,qClock.y,"),
		inputs: { inputImageTexture: vertical },
		uniforms,
		clockSize: true,
		clock: (frame) => {
			const value = iris(frame);
			const factor = value > 0.75 ? 0.7 : 1;
			return [
				Math.min(1, Math.sqrt(value * 2)),
				value * 3,
				0,
				0,
				0,
				0,
				Math.max(1, Math.floor(width * factor)),
				Math.max(1, Math.floor(height * factor)),
			];
		},
	});
	const blurred = graph.stage({
		source: fragment({ bytes: copy }),
		inputs: { inputImageTexture: bokeh },
		uniforms: {},
	});
	const pre = apply({ base: shimmer, layer: blurred, mode: 0 });
	const exposed = graph.stage({
		source: fragment({
			bytes: finish,
			replace: { u_Intensity: "qClock.x", u_IntensityFilter: "qClock.y" },
		}),
		inputs: { u_InputTex: pre, filterTex: -3 },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1, use_linear_light: 0 },
		clock: (frame) => {
			const ev = exposure(frame);
			return [
				ev *
					(luminance === undefined
						? 1
						: fade(frame) *
							(ev > 0 ? luminance * 1.5 : Math.min(1, luminance / 0.4))),
				luminance === undefined ? 1 : filterWeight(frame),
			];
		},
	});
	apply({ base: pre, layer: exposed, mode: 0 });
	compositeLastLayer({ graph });
	const index = heartPlateClock({ frameRate, speed, track: plate });
	const video = (f: FrameTime) => [index(f)];
	return { graph, video, localTime, timing: { duration: cycle, speed } };
}
export function openHeartSweep(session: LayerSession) {
	return openLayerSession({ ...session, ...heartSweepPlan(session) });
}
