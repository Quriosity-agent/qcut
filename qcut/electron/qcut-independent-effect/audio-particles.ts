import { particleSprite } from "./particle-sprite.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { AUDIO_PARTICLES } from "./audio-particles-preset.js";
import { bassNormalizer } from "./bass-spectrum.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { deepGlow } from "./layer-footage-glow.js";
import { openFrameWorker } from "./lumi-session.js";
import { BASS_START, BASS_COUNT } from "./player-spectrum.js";
import { maskStream } from "./portrait-mask-stream.js";
import { readReactiveSpectrum } from "./reactive-spectrum.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Options {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	file: string;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	images: readonly Buffer[];
	shaders: readonly Buffer[];
	readMask: () => SkinMaskFrame;
}
export function particleClock({
	speed,
	intensity,
}: {
	speed: number;
	intensity: number;
}) {
	let time = 0;
	let previous = 0;
	let normalize = bassNormalizer();
	const silent = new Float32Array(BASS_COUNT);
	return ({
		seconds,
		spectrum,
	}: {
		seconds: number;
		spectrum?: Float32Array;
	}) => {
		const t = seekSeconds({ seconds });
		const dt = t - previous;
		if (dt < -0.001) {
			time = 0;
			normalize = bassNormalizer();
		}
		previous = t;
		readReactiveSpectrum({ spectrum });
		const level = normalize({
			bins:
				spectrum?.subarray(BASS_START - 1, BASS_START - 1 + BASS_COUNT) ??
				silent,
		});
		if (dt >= 0.01 && dt < 0.2)
			time += 3 * speed * dt * (1 + intensity * (level ** 2.5 - 1));
		return time;
	};
}

export function particleColor({
	hue,
	saturation,
	value,
}: {
	hue: number;
	saturation: number;
	value: number;
}) {
	if (hue < 0.01) return Array<number>(3).fill(saturation * value);
	const scale = (n: number) => (n - 0.01) / 0.99;
	const v = scale(value),
		s = scale(saturation);
	return [5, 3, 1].map((offset) => {
		const k = (offset + scale(hue) * 6) % 6;
		return v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
	});
}

export async function openAudioParticles({
	width,
	height,
	maskWidth,
	maskHeight,
	file,
	signal,
	values,
	images,
	shaders,
	readMask,
}: Options) {
	const [
		intensity = 0.75,
		cutout = 0.5,
		number = 0.2,
		size = 0.55,
		sprite = 0,
		noise = 0.2,
		soft = 0.7,
		range = 0.5,
		rotate = 0,
		speed = 0.33,
		distortion = 0.33,
		opacity = 0.66,
		distance = 0.1,
		hue = 0,
		saturation = 0.75,
		value = 1,
	] = values;
	const index = Math.max(1, Math.ceil(sprite * 4));
	const textures = [0, index].map((i) => AUDIO_PARTICLES.images[i]);
	const pixels = await Promise.all(
		textures.map(({ width, height }, i) =>
			decodeLayerPng({
				png: images[i === 0 ? 0 : index],
				width,
				height,
				signal,
			})
		)
	);
	const mask = maskStream({
		width: maskWidth,
		height: maskHeight,
		orientation: "top-left",
	});
	const graph = layerGraph({ width, height });
	const tick = particleClock({ speed, intensity });
	let time = 0;
	const count = number * 50000;
	const extent = noise * 20 + 0.01;
	const layer = graph.during({
		visible: () => count >= 1,
		render: () =>
			graph.stage({
				...particleSprite({
					vertex: shaders[0],
					shader: shaders[1],
					instances: Math.max(1, Math.floor(count)),
					replace: {
						iTime: "qClock.x",
						u_View: "mat4(1.,0.,0.,0.,0.,1.,0.,0.,0.,0.,1.,0.,0.,0.,10.,1.)",
					},
				}),
				inputs: {
					inputTex: 0,
					materialTex: -2,
					pSizeOverLifeTex: -1,
					pOpacityOverLifeTex: -1,
				},
				uniforms: {
					u_ScreenParams: screenParams({ width, height }),
					sliderNumber: 1,
					particleTotalNum: count,
					pLife: 6,
					particleTotalSeed: Math.max(20, count / 100),
					randSeed: 23.8700008392334,
					emitterTranslationZ: -21.9,
					emitterScaleX: extent,
					emitterScaleY: extent,
					emitterScaleZ: extent,
					pColor: particleColor({ hue, saturation, value }),
					pVeloZ: 5,
					pVeloRandomZ: 2,
					accelerationZ: 5,
					accelerationRandomZ: 2,
					resistance: 0.51,
					sliderSpeed: 1,
					turbulence: (distortion * 20) / 3,
					pSize: size / 50,
					pSizeRandom: Math.min(0.2, size * 5) / 50,
					pSizeRatioX: 1,
					pSizeRatioY: 1,
					pOpacity: opacity,
					pShapeType: 2,
					u_cameraDistance: distance,
				},
				clock: () => [time],
			}),
	});
	const glow = deepGlow({
		graph,
		width,
		height,
		layer,
		stages: shaders.slice(2, 7),
		exposure: soft * 1.5,
		radius: range * 150,
	});
	const mirror = rotate > 0.33;
	const oriented = mirror
		? graph.place({
				layer: glow,
				pose: { scaleX: -1, scaleY: rotate <= 0.66 ? -1 : 1 },
			})
		: glow;
	graph.stage({
		source: fragment({ bytes: shaders[7] }),
		inputs: {
			u_sourceTexture: oriented,
			u_maskTexture: -3,
			u_inputTexture: 0,
			u_baseTexure: glow,
		},
		uniforms: {
			u_hasBlend: Number(mirror),
			u_hasBaseTexture: 1,
			u_hasSourceTexture: 1,
			u_hasTrs: 0,
			u_hasMatte: Number(cutout >= 0.5),
		},
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...pixels, ...graph.geometry],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [
				...textures.map(({ width, height }) => ({ width, height })),
				mask.texture,
			],
		},
		prepare: async ({ seconds, duration, spectrum }) => {
			time = tick({ seconds, spectrum });
			mask.update({ mask: readMask() });
			return [
				graph.timing({ time, seconds, duration }),
				Buffer.of(1),
				mask.data,
			];
		},
	});
}
