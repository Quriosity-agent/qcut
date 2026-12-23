import { pairedShaders } from "./layer-vertex.js";
import { sourceOverStage } from "./source-composite.js";
import { sequenceFrameIndex } from "./sequence.js";
import { layerAnimation } from "./layer-animation.js";
import type { LayerSession } from "./layer-session.js";
import { illuminantMatrix } from "./plate-temperature.js";
import { fragment, materialStages, openGraphSession } from "./seek-graph.js";
import { SEEK_MASKS_PRESETS } from "./seek-masks-presets.js";
export type MaskKind = (typeof SEEK_MASKS_PRESETS)[number]["kind"];
export function isSeekMask(kind: string): kind is MaskKind {
	return SEEK_MASKS_PRESETS.some((p) => p.kind === kind);
}
export function circleTime({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	const rate = speed === undefined ? 1 : Math.fround(0.5 + 1.5 * speed);
	const elapsed = 3.87 + (Math.round(seconds * 1e6) / 1e6) * rate;
	return {
		time: ((elapsed % 8.633) / 8.633) * 259,
		mask: sequenceFrameIndex({
			seconds,
			profile: { frames: 259, fps: 30, initialSpeed: rate },
			startOffset: 3.87,
		}),
	};
}
function circles(session: LayerSession) {
	const {
		values: [speed, filterIns = 1],
		data,
		width,
		height,
	} = session;
	const channel = layerAnimation({
		animation: data.animation,
		trackTable: "ae_attribute",
	});
	const scale = channel({ name: "ADBE_Scale_0_0" });
	const y = channel({ name: "ADBE_Position_0_0", axis: 1 });
	const [main, tile] = materialStages(session);
	const size = Math.min(width, height);
	const [u_RVec3, u_GVec3, u_BVec3] = illuminantMatrix({
		kelvin: 10500,
		tint: -0.2,
	});
	const screen = [width, height, 1 / width, 1 / height];
	return openGraphSession({
		...session,
		passes: [
			{
				width: size,
				height: size,
				source: fragment({
					bytes: main,
					replace: { imgMove: "qClock.x", iTime: "qClock.z" },
				}),
				inputs: { inputImageTexture: 0, _MainTex: -2, filterTex: -1 },
				uniforms: {
					u_ScreenParams: [size, size, 1 / size, 1 / size],
					imgW: width,
					imgH: height,
					imgScale: 1,
					filterIns,
					u_RVec3,
					u_GVec3,
					u_BVec3,
				},
			},
			{
				source: fragment({ bytes: tile, replace: { imgSize: "qClock.y" } }),
				inputs: { inputImageTexture: 1 },
				uniforms: { u_ScreenParams: screen },
			},
			sourceOverStage({ layer: 2 }),
		],
		indices: ({ seconds }) => [circleTime({ seconds, speed }).mask],
		clock: ({ seconds }) => {
			const frame = circleTime({ seconds, speed });
			return [(y(frame) - 610) / 1220, scale(frame) / 100, seconds];
		},
	});
}
export function inkLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / (height + 0.001);
	if (aspect > 14 / 9) return { choice: 4, scale: 1 / 0.68, offset: 0 };
	if (aspect > 7 / 6) return { choice: 2, scale: 1 / 0.78, offset: 0 };
	if (aspect > 7 / 8) return { choice: 0, scale: 1 / 0.68, offset: 0 };
	if (aspect > 21 / 32) return { choice: 1, scale: 1 / 0.81, offset: -0.05 };
	return { choice: 3, scale: 1 / 0.75, offset: -0.08 };
}
function inkBorder(session: LayerSession) {
	const {
		values: [colOffset = 0.3, filterHow = 1, noise = 1, rate, opacity = 1],
		width,
		height,
		profile,
		data,
	} = session;
	const { choice, scale, offset } = inkLayout(session);
	const speed = rate === undefined ? 1 : Math.fround(0.08 + 0.92 * rate);
	const [bottom, top, texture, vertex] = materialStages(session);
	const [stream] = profile.streams ?? [];
	const strip = stream?.strips[choice];
	const edge = 3 + choice;
	if (!strip || !profile.textures[edge])
		throw new Error("Missing ink border layout.");
	const textures = [...profile.textures.slice(0, 3), profile.textures[edge]];
	return openGraphSession({
		...session,
		profile: {
			...profile,
			textures,
			streams: [{ ...stream, strips: [strip] }],
		},
		data: {
			...data,
			textures: [...data.textures.slice(0, 3), data.textures[edge]],
		},
		premultiply: { name: "*", rounding: "byte" },
		passes: [
			{
				sourceAlpha: true,
				source: fragment({ bytes: bottom }),
				inputs: { inputImageTexture: 0, _MainTex: -4, myfilter: -1 },
				uniforms: {
					scale,
					offset_y: offset,
					alphaFactor: 1,
					blendMode: 0,
					usefilter: 1,
					filterHow,
					speed,
				},
			},
			{
				source: fragment({ bytes: top }),
				inputs: {
					inputImageTexture: 1,
					_MainTex: -5,
					myfilter: -1,
					color_line: -2,
				},
				uniforms: {
					scale: 1,
					alphaFactor: opacity,
					colOffset,
					blendMode: 0,
					usefilter: 0,
					filterHow: 1,
					speed,
				},
			},
			{
				sourceAlpha: true,
				...pairedShaders({ fragment: texture, vertex }),
				inputs: { inputImageTexture: 2, _MainTex: -3, myfilter: -1 },
				uniforms: {
					alphaFactor: noise,
					blendMode: 14,
					usefilter: 0,
					speed: 1,
					filterHow: 1,
					baseTexWidth: width,
					baseTexHeight: height,
					sucaiW: 720,
					sucaiH: 1280,
					alignMode: 0,
				},
			},
			sourceOverStage({ layer: 3 }),
		],
		indices: ({ seconds }) => [
			sequenceFrameIndex({
				seconds,
				profile: { fps: 12, frames: 6, initialSpeed: speed },
			}),
		],
		clock: () => [],
	});
}
export function openSeekMask({
	kind,
	...session
}: LayerSession & { kind: MaskKind }) {
	switch (kind) {
		case "ink-border":
			return inkBorder(session);
		case "circle-split":
			return circles(session);
	}
}
