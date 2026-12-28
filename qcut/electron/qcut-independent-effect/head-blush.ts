import type { FacePropSample } from "./face-prop-transform.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { blendFill, fillSticker } from "./face-fill.js";
import { enlargedHead } from "./head-layer.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import {
	crowdSurface,
	faceGeometry,
	singleFaceIndices,
	surfacePacket,
} from "./tint-surface.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";

export interface BlushProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-blush";
	requiresMatte: false;
	assets: readonly EffectAsset[];
}
export const BLUSH_FACE: BlushProfile = {
	"family": "face-prop",
	"kind": "face-blush",
	"effectId": "7576896127967218969",
	"name": "红温大头",
	"resourceId": "7576896127967218969",
	"packageHash": "3e25b179dd6e6407bb9ba343a311c324",
	"category": "31759",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"streams": [],
	"slider": "effects_adjust_size",
	"defaultValue": 0.5,
	"secondarySlider": "effects_adjust_intensity",
	"secondaryDefault": 0.5,
	"assets": [
		{
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 3616,
			"sha256":
				"7f8c01310e048ab306863cf9ee957a5e7da4024ef1c0bbf64799e6c08124b49f",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"mesh",
				"trueMask.mesh",
			],
			"size": 45481,
			"sha256":
				"85109f8014aa9eac83fb2506804670ff78b746084f48e1b703cdadff9e8c359d",
		},
		{
			"segments": ["AmazingFeature", "resource", "images", "bzrl.png"],
			"size": 21907,
			"sha256":
				"95706ec401503fd9c7bffa92ffa5619659d4d0d8228bc52be1560cfd76a4ff9a",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"99938fc52d3970071a3d406f9caff75b.frag",
			],
			"size": 623,
			"sha256":
				"b834de7129e4d65a9f08ae8209ac9d726cc044ed0622cc0f220b60fb2af12fef",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"c5a980dd51b24c117152df2522625f55.frag",
			],
			"size": 201,
			"sha256":
				"1a0ab5a76b7036edf39d74dcc547c36abcfbc11b2a7b6467ac87054a045ed774",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFill",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"d1bebb0dbe4f9d4ad345f03a2ffd3029.frag",
			],
			"size": 2154,
			"sha256":
				"edb2d23aa4c56b38a3579179e140314a73355c54def680e40f85561267c46af2",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiGaussianBlur",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
			],
			"size": 4189,
			"sha256":
				"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiGaussianBlur",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
			],
			"size": 4153,
			"sha256":
				"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiLayer",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"311011f458f3dd960d75dc31e1ae2f74.frag",
			],
			"size": 7334,
			"sha256":
				"4b4424f16b6cbccb5775c1455980b0c3d1bef2186dbac1436714e67e80304ee3",
		},
	],
};

export async function blushAssets({
	profile,
	signal,
}: {
	profile: BlushProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: profile.assets,
	});
	if (!files) return;
	const [, mesh, image, uv, mask, fill, y, x, blend] = files;
	return {
		image,
		uv,
		mask,
		fill,
		x,
		y,
		blend,
		geometry: faceGeometry({ bytes: mesh, crowd: true }),
		repeatFirst: singleFaceIndices({ bytes: mesh }),
	};
}

interface Settings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

const paint = { width: 720, height: 720, stream: false };

export function blushGraph({
	width,
	height,
	values,
	assets,
}: Settings & {
	assets: NonNullable<Awaited<ReturnType<typeof blushAssets>>>;
}) {
	const [size = 0.5, intensity = 0.5] = values;
	if (!(size >= 0 && size <= 1 && intensity >= 0 && intensity <= 1))
		throw new RangeError("Invalid head blush controls.");
	const graph = layerGraph({ width, height });
	const textures = [crowdSurface, paint];
	let base = 0;
	if (size > 0 && intensity > 0) {
		const side = Math.fround(1.07) * 2 * Math.fround(size);
		const texture = graph.stage({
			source: fragment({ bytes: assets.uv }),
			inputs: { u_inputTexture: -2 },
			uniforms: {
				u_offsetUV: [0.5, 0.5],
				u_ScreenParams: screenParams({ width, height }),
				u_scaleUV: [side, side],
			},
		});
		const coverage = fillSticker({
			graph,
			width,
			height,
			geometry: assets.geometry,
			mask: assets.mask,
			texture,
		});
		const filled = graph.stage({
			source: fragment({ bytes: assets.fill }),
			inputs: { u_InputTexture: coverage },
			uniforms: {
				u_Color: [1, 0, 0],
				u_Opacity: 1,
				u_Alpha: Math.fround(0.45) * 2 * Math.fround(intensity),
			},
		});
		const front = gaussianPass({
			graph,
			width,
			height,
			layer: filled,
			x: assets.x,
			y: assets.y,
			maximum: 30,
			strength: 30,
		});
		base = blendFill({ graph, layer: assets.blend, front, mode: 2 });
	}
	const head = enlargedHead({
		graph,
		textures,
		width,
		height,
		base,
		settings: { scale: 1.35, feather: 0.1, spriteScale: 1 },
	});
	const blank = Buffer.alloc(crowdSurface.width * 4);
	function prepare({
		sample,
		seconds,
		duration,
	}: {
		sample: FacePropSample | null;
		seconds: number;
		duration: number;
	}) {
		const vertices = sample
			? surfacePacket({ sample, crowd: true, repeatFirst: assets.repeatFirst })
			: blank;
		const packets = head.prepare({
			sample: sample?.landmarks
				? { ...sample, points: sample.landmarks }
				: null,
		});
		return [
			graph.timing({ seconds, duration, time: seconds }),
			Buffer.of(1),
			vertices,
			...packets,
		];
	}
	return { graph, textures, prepare };
}

export async function openHeadBlush({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
}: Settings & {
	profile: BlushProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		blushAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing head blush artwork.");
	const { graph, textures, prepare } = blushGraph({
		width,
		height,
		values,
		assets,
	});
	const image = await decodeEffectImage({
		bytes: assets.image,
		pixels: paint.width * paint.height,
		signal,
	});
	premultiplyRgba({ pixels: [image], rounding: "nearest" });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures,
		},
		pixels: [image, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			return prepare({ sample, seconds, duration });
		},
	});
}
