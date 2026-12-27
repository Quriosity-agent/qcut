import { fragment } from "./seek-graph.js";
import type { FrameTime } from "./layer-composition.js";
import type { KineticPlan } from "./layer-kinetic.js";
export function channelGlow({
	plan,
	layer,
	materials,
	brightness,
	screenMode = false,
}: {
	plan: KineticPlan;
	layer: number;
	materials: readonly Buffer[];
	brightness: (f: FrameTime) => number;
	screenMode?: boolean;
}) {
	const { width, height } = plan;
	const amber = plan.kind === "prism-bounce";
	const w = Math.min(screenMode ? 360 : 240, width);
	const h = Math.max(1, Math.floor((height * w) / width));
	return splitChannelGlow({
		plan,
		layer,
		materials,
		brightness,
		size: { width: w, height: h },
		mirror: true,
		channels: [1, 1.2, 1.4, 1],
		threshold: amber ? 0 : screenMode ? 0.3 : 0.5,
		spread: 0.1,
		quality: screenMode ? 13 : 30,
		combine: Number(screenMode || amber),
		color: amber ? [1, 0.982408, 0.844665] : [1, 1, 1],
		...(amber ? { dither: 0.2 } : {}),
	});
}

export function channelWeights({
	radius,
	channels = [1, 1.2, 1.4],
}: {
	radius: number;
	channels?: readonly number[];
}) {
	const radii = channels.map((c) => Math.fround(radius * c));
	const sigma = radii.map((r) => 2 * Math.fround(r / Math.fround(2.4)) ** 2);
	return { radii, sigma };
}
export function splitChannelGlow({
	plan,
	layer,
	materials: [mask, xRG, yRG, xBA, yBA, blend],
	brightness,
	size,
	threshold,
	spread,
	quality = 30,
	channels,
	verticalChannels,
	sobel = false,
	combine = 0,
	color = [1, 1, 1],
	pattern,
	palette,
	faceMask,
	filterTexture,
	horizontalSpread,
	outputSize,
	maskMix,
	maskColor = [0, 0, 0],
	glowUnderSource = 0,
	tint,
	tone,
	mirror = false,
	dither,
}: {
	plan: Pick<KineticPlan, "width" | "height" | "graph">;
	layer: number;
	materials: readonly Buffer[];
	brightness: (f: FrameTime) => number;
	size: { width: number; height: number };
	threshold: number | ((frame: FrameTime) => number);
	spread: number | ((frame: FrameTime) => number);
	outputSize?: { width: number; height: number };
	quality?: number;
	channels?: readonly number[];
	verticalChannels?: readonly number[];
	sobel?: boolean;
	combine?: number;
	color?: number | number[];
	pattern?: number;
	palette?: { texture: number; offset: number; intensity: number };
	faceMask?: number;
	filterTexture?: number;
	horizontalSpread?: (f: FrameTime) => number;
	maskMix?: (f: FrameTime) => number;
	maskColor?: [number, number, number];
	glowUnderSource?: number;
	tint?: { hChange: number; colIns: number; brightnessIns: number };
	tone?: (f: FrameTime) => readonly [number, number, number, number];
	mirror?: boolean;
	dither?: number;
}) {
	const { width, height, graph } = plan;
	const { width: w, height: h } = size;
	const baseRadius = typeof spread === "number" ? spread * w : 0;
	const horizontal = channelWeights({ radius: baseRadius, channels });
	const vertical = verticalChannels
		? channelWeights({ radius: baseRadius, channels: verticalChannels })
		: horizontal;
	const selected = graph.stage({
		...size,
		source: fragment({
			bytes: mask,
			replace: {
				...(maskMix ? { glowFromAlpha: "qClock.x" } : {}),
				...(typeof threshold === "function" ? { threshold: "qClock.y" } : {}),
			},
		}).replace(/\bsmooth\b/g, "qSmooth"),
		inputs: { inputTexture: layer },
		...(maskMix || typeof threshold === "function"
			? {
					clock: (f: FrameTime) => [
						maskMix?.(f) ?? 0,
						typeof threshold === "function" ? threshold(f) : 0,
					],
				}
			: {}),
		uniforms: {
			...(typeof threshold === "number" ? { threshold } : {}),
			color: maskColor,
			...(sobel ? { u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h] } : {}),
			...(maskMix ? {} : { glowFromAlpha: 0 }),
		},
	});
	function pair({ x, y, max }: { x: Buffer; y: Buffer; max: number }) {
		let input = selected;
		for (const [axis, bytes] of [x, y].entries()) {
			const { radii, sigma } = axis === 0 ? horizontal : vertical;
			const stretch = axis === 0 ? horizontalSpread : undefined;
			const animated = typeof spread === "function" ? spread : undefined;
			const dynamic = stretch || animated;
			const swizzle = radii.length === 3 ? ".xyz" : "";
			const base = fragment({
				bytes,
				replace: dynamic
					? { ColorRadius: "qClock" + swizzle, ColorSigma: "qExtra" + swizzle }
					: {},
			});
			const source = mirror
				? base.replace(
						/texture2D\(inputTexture, (uv[12]|_[0-9]+)\)/g,
						"texture2D(inputTexture,1.-abs(1.-mod($1,vec2(2.))))"
					)
				: base;
			input = graph.stage({
				...size,
				source,
				inputs: { inputTexture: input },
				...(dynamic
					? {
							clock: (f: FrameTime) => {
								const mult = stretch?.(f);
								// Horizontal stretch leaves the coverage channel at its base radius.
								const factors =
									mult === undefined
										? ((axis === 1 ? verticalChannels : undefined) ?? channels)
										: [mult, mult * 1.2, mult * 1.4, 1];
								const weights = channelWeights({
									radius: animated ? animated(f) * w : baseRadius,
									channels: factors,
								});
								return [
									...weights.radii,
									...(weights.radii.length === 3 ? [0] : []),
									...weights.sigma,
								];
							},
						}
					: {}),
				uniforms: {
					u_ScreenParams: [w, h, 1 / w, 1 / h],
					...(dynamic ? {} : { ColorRadius: radii, ColorSigma: sigma }),
					MaxRadius: max,
					...(dither === undefined ? {} : { dither }),
					edgeMode: 1,
				},
			});
		}
		return input;
	}
	const rg = pair({ x: xRG, y: yRG, max: Math.floor(quality) });
	const ba = pair({ x: xBA, y: yBA, max: quality });
	return graph.stage({
		...outputSize,
		source: fragment({
			bytes: blend,
			replace: {
				brightness: "qClock.x",
				...(tone ? { GlowColor: "qClock.yzw", u_Intensity: "qExtra.x" } : {}),
			},
		}),
		inputs: {
			inputTexture: layer,
			blurTexture1: rg,
			blurTexture2: ba,
			bgTexture: 0,
			...(filterTexture === undefined ? {} : { filterTex: filterTexture }),
			...(faceMask === undefined ? {} : { fcTexture: faceMask }),
			...(pattern === undefined ? {} : { GlowColorPattern: pattern }),
			...(palette ? { colLineTex: palette.texture } : {}),
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			...(tone
				? {
						u_Alpha: 1,
						u_Offset: 0,
						u_GrayscaleCorrect: 1,
						use_linear_light: 0,
					}
				: { GlowColor: color }),
			combine,
			glowUnderSource,
			sourceOpacity: 1,
			hasBgTex: 0,
			lightBackground: 0,
			bgBrightness: 1,
			bgTextureSize: [1, 1],
			...(palette
				? { colOffset: palette.offset, glowIns: palette.intensity }
				: {}),
			...tint,
		},
		clock: (f) => [brightness(f), ...(tone ? tone(f) : [])],
	});
}
