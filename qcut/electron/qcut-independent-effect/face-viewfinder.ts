import type { FacePropSample } from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { decodeEffectImage } from "./texture-asset.js";
import { premultiplyRgba } from "./layer-alpha.js";

export async function decodeViewfinder({
	png,
	width,
	height,
	signal,
}: {
	png: Buffer;
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	if (
		png.length < 24 ||
		png.readUInt32BE(16) !== width ||
		png.readUInt32BE(20) !== height
	)
		throw new Error("Invalid viewfinder texture size.");
	const image = await decodeEffectImage({
		bytes: png,
		pixels: width * height,
		signal,
	});
	premultiplyRgba({ pixels: [image] });
	return image;
}

export function viewfinderFrame({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / (height + 0.001);
	if (aspect > 14 / 9)
		return { frame: -9, mirrorX: 0.62, mirrorY: 0.7, imgSize: 0.86 };
	if (aspect > 7 / 6)
		return { frame: -8, mirrorX: 0.75, mirrorY: 0.65, imgSize: 0.87 };
	if (aspect > 7 / 8)
		return { frame: -7, mirrorX: 0.58, mirrorY: 0.63, imgSize: 0.8 };
	if (aspect > 21 / 32)
		return { frame: -6, mirrorX: 0.64, mirrorY: 0.77, imgSize: 0.87 };
	return { frame: -5, mirrorX: 0.75, mirrorY: 0.644, imgSize: 0.86 };
}

export function viewfinderIndices({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	const radius =
		speed < 0.01
			? 10000
			: speed < 0.33
				? 2 - (speed - 0.01) / 0.32
				: 1 - (0.5 * (speed - 0.33)) / 0.67;
	const shutter = (seconds + 1) % (0.4 + radius);
	return [
		Math.min(11, Math.floor(shutter * 30 + 1e-6)),
		Math.floor(seconds * 30 + 1e-6) % 57,
	];
}

export function viewfinderMaterial({
	graph,
	width,
	height,
	shaders,
	controls,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: Buffer[];
	controls: number[];
}) {
	if (shaders.length !== 12 || controls.length !== 5)
		throw new Error("Incomplete viewfinder material.");
	const [
		vertical,
		compose,
		shutter,
		horizontal,
		mask,
		grade,
		look,
		edgeX,
		softX,
		edgeY,
		highlights,
		softY,
	] = shaders;
	const [speed, texture, luminance, intensity, filter] = controls;
	const grid = { inputWidth: 720, inputHeight: 1280 };
	const params = {
		u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
	};
	const { frame, ...placement } = viewfinderFrame({ width, height });
	let input = graph.stage({
		source: fragment({ bytes: highlights }),
		inputs: { u_albedo: 0 },
		uniforms: { threshold1: 2.09 },
	});
	input = graph.stage({
		source: fragment({ bytes: edgeX }),
		inputs: { inputImageTexture: input },
		uniforms: { ...grid, blurSize: 2, blurRadius: 2 },
	});
	input = graph.stage({
		source: fragment({ bytes: edgeY }),
		inputs: { inputImageTexture: input, oriTexture: 0, outTexture: 0 },
		uniforms: { ...grid, blurSize: 2, blurRadius: 2, intensity: 3 },
	});
	for (const bytes of [softX, softY]) {
		input = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: input },
			uniforms: { ...grid, blurSize: filter * 0.6 },
		});
	}
	input = graph.stage({
		source: fragment({ bytes: look }).replace(
			"#define uv1 vUv",
			"#define uv1 vec2(vUv.x,1.-vUv.y)"
		),
		inputs: {
			inputImageTexture: input,
			MaskImageTexture: -1,
			inputImageTexture2: -3,
		},
		uniforms: { intensity: 1.5 },
	});
	input = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: input, inputImageTexture2: -2 },
		uniforms: { uniAlpha1: filter },
	});
	const photo = graph.stage({
		source: fragment({ bytes: shutter }),
		inputs: { inputImageTexture: input, _MainTex: -10 },
		uniforms: {},
	});
	const alpha = graph.stage({
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
		source: fragment({ bytes: mask }),
		inputs: { _MainTex: -10 },
		uniforms: { imgSize: placement.imgSize },
	});
	input = photo;
	for (const bytes of [horizontal, vertical])
		input = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: input },
			uniforms: { ...params, blurSize: 7, imgSize: placement.imgSize },
		});
	let flag = 0,
		centerX = 0.5,
		centerY = 0.5;
	// The noise helper shadows the iTime uniform that is replaced by a clock macro.
	const dynamic = Buffer.from(
		compose
			.toString()
			.replace("n11(float iTime", "n11(float phase")
			.replace("float idTime = iTime", "float idTime = phase")
	);
	graph.stage({
		source: fragment({
			bytes: dynamic,
			replace: {
				iTime: "qClock.x",
				centerX: "qClock.y",
				centerY: "qClock.z",
				flag: "qClock.w",
			},
		}),
		inputs: {
			inputImageTexture: photo,
			sucaiTexture: frame,
			blurTexture: input,
			myfilter: -4,
			_MainTex: -11,
			kmAlpha: alpha,
		},
		uniforms: {
			...params,
			...placement,
			filterIns: filter,
			speed: intensity,
			redIns: texture,
			mirrorIns: 1 + luminance,
		},
		clock: ({ seconds }) => [seconds, centerX, centerY, flag],
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		if (sample?.points.length) {
			if (sample.points.length !== 106)
				throw new RangeError("Expected 106 viewfinder landmarks.");
			const yaw = sample.yaw ?? 0;
			const anchor = sample.points[46];
			const side = sample.points[yaw < 0 ? 82 : 83];
			const fraction = 2 * Math.abs(yaw);
			centerX = (anchor.x + (side.x - anchor.x) * fraction) / width;
			centerY = 1 - (anchor.y + (side.y - anchor.y) * fraction) / height;
			flag = Math.min(1, flag + 0.1);
		} else flag = 0;
		return viewfinderIndices({ seconds, speed });
	};
}
