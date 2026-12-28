import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { layerGraph, type Pose } from "./layer-composition.js";
import { layerNumberTracks } from "./layer-number-tracks.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { openFrameWorker } from "./lumi-session.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { eraseForeground } from "./portrait-eraser.js";
import { maskStream } from "./portrait-mask-stream.js";
import { petalEmitter } from "./petal-emitter.js";
import { PETALS } from "./portrait-petals-preset.js";
import { decodeEffectImage } from "./texture-asset.js";
import { fragment, historyStep } from "./seek-graph.js";
import { openTextureSequences } from "./seek-stream.js";

interface Options {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	controller?: Buffer;
	images: readonly Buffer[];
	signal: AbortSignal;
	file: string;
	frameRate: number;
	readMask: () => SkinMaskFrame;
}

// This composition locks its two emitters to the entering silhouette.
export function petalOrigins({ mask }: { mask: SkinMaskFrame }): Pose[] {
	const rect = silhouetteBounds(mask);
	const near = { scaleX: -1 };
	if (!rect)
		return [
			{
				x: 791 / 1422,
				y: 1 - 1115 / 1422,
				scaleX: 1.29254571,
				scaleY: 1.43881857,
			},
			{ x: 919 / 1422, y: 1 - 815 / 1422, scale: 1.29254571 },
			near,
		];
	const place = ({ fraction }: { fraction: number }) => {
		const offset = rect.y + fraction * rect.height + 200 / 1422;
		return {
			x: rect.x + 0.5 * rect.width,
			y: 1 - offset,
			scale: 2 * Math.max(offset, 1 - offset),
		};
	};
	return [place({ fraction: 1 }), place({ fraction: 0.5 }), near];
}
export function petalClock({
	script,
	speed,
}: {
	script: Buffer;
	speed?: number;
}) {
	const channel = layerNumberTracks({ script, speed });
	const rate = layerSpeed({ speed });
	const opacity = channel({ name: "LumiLayer_236-trs-blend#opacity" });
	const tracks = [236, 220, 214].map((id) =>
		channel({ name: `LumiAnimSeqLoadAndCrop_${id}-effect0#seqTime` })
	);
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const time = layerElapsed({ seconds, speed: rate });
		const fade = Math.min(
			1,
			Math.max(0, duration - seconds) /
				(0.19542686060855 * Math.min(1, duration / 3.4))
		);
		const alpha = [
			opacity({ seconds }) / 100,
			1,
			Number(time >= 1.7 && time <= 3.13333333333333),
		].map((v) => v * fade);
		return {
			alpha,
			indices: tracks.map((sample, i) => {
				const { fps, strips } = PETALS.streams[i];
				return Math.min(
					strips[0].frames - 1,
					Math.floor(Math.fround(sample({ seconds }) + 0.5 / fps) * fps)
				);
			}),
		};
	};
}

export async function openPetals({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	shaders,
	script,
	controller,
	images,
	signal,
	file,
	frameRate,
	readMask,
}: Options) {
	if (!controller) throw new Error("Missing petal backdrop animation.");
	const [speed] = values;
	const clock = petalClock({ script, speed });
	const opacity = layerNumberTracks({ script: controller, speed })({
		name: "LumiPortraitEraser_68-effect0#opacity",
	});
	const streams = await openTextureSequences({
		profile: PETALS,
		width,
		height,
		signal,
	});
	if (!streams) throw new Error("Missing petal sequences.");
	const mask = maskStream({
		width: maskWidth,
		height: maskHeight,
		orientation: "top-left",
	});
	const textures = PETALS.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		textures.map(({ width, height }, index) =>
			decodeEffectImage({
				bytes: images[index],
				pixels: width * height,
				signal,
			})
		)
	);
	// Only the atlas carries color. The other two textures are lifetime curves.
	premultiplyRgba({ pixels: [pixels[0]], rounding: "byte" });
	const graph = layerGraph({ width, height });
	let hasMatte = false;
	let origins: Pose[] = [];
	let now: ReturnType<typeof clock>;
	const erased = eraseForeground({
		graph,
		width,
		height,
		shaders,
		quality: 0.5,
		stretch: 1,
		removal: { texture: 1, hasMatte: () => hasMatte, opacity },
	});
	const emitter = petalEmitter({
		graph,
		width,
		height,
		background: erased,
		shaders,
		number: values[1] ?? 1,
		frameRate,
	});
	let background = emitter.source;
	for (const [index, sequence] of PETALS.streams.entries()) {
		const crop = sequenceCrop({
			graph,
			bytes: shaders[13],
			width,
			height,
			input: -2 - textures.length - index,
			dimension: sequence.strips[0].width,
			edgeType: 0,
			pose: { x: 0.5, y: 0.5, pivotX: 0.5, pivotY: 0.5, scale: 1 },
		});
		const bright = graph.stage({
			source: fragment({ bytes: shaders[14] }),
			inputs: { u_inputTexture: crop },
			uniforms: { u_intensity: index === 2 ? 0.093 : 0.114 },
		});
		background = graph.place({
			layer: bright,
			over: { background },
			pose: () => ({ ...origins[index], opacity: now.alpha[index] }),
		});
	}
	const step = historyStep({ frameRate });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...pixels, ...graph.geometry],
		material: {
			textures: [mask.texture, ...textures, ...streams.textures],
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			history: emitter.history,
		},
		prepare: async ({ seconds, duration }) => {
			const frame = readMask();
			const change = step({ seconds, duration });
			if (!change) origins = petalOrigins({ mask: frame });
			mask.update({ mask: frame });
			hasMatte = frame.bytes.some(Boolean);
			emitter.update({ seconds, change });
			now = clock({ seconds, duration });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const [head, ...chunks] = await streams.prepare({
				seconds,
				timing,
				indices: now.indices,
			});
			return [head, Buffer.of(change, 1), mask.data, ...chunks];
		},
	});
}
