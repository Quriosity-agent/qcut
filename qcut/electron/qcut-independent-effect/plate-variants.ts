import { OVERLAY_PLATES } from "./plate-overlay-presets.js";
import { BORDER_PRESETS } from "./plate-border-presets.js";
import type { PlatePreset } from "./plate-presets.js";

export interface PlateAsset {
	filename: string;
	size: number;
	sha256: string;
	textureWidth: number;
	textureHeight: number;
}

export interface PlateVariant extends PlateAsset {
	ratios: readonly number[];
	frames?: number;
	fps?: number;
	behind?: PlatePreset["behind"];
	zoom?: number;
}

export type VariantPreset = Omit<PlatePreset, keyof PlateAsset | "variants"> & {
	variants: readonly [PlateVariant, ...PlateVariant[]];
};

// The same MP4 can be assigned to multiple canvas ratios. Encoded pixel dimensions
// are often rounded for chroma alignment and do not define the selection boundary.
export function selectPlateSource({
	profile,
	width,
	height,
}: {
	profile: PlatePreset;
	width: number;
	height: number;
}): PlatePreset {
	if (!profile.variants) return profile;
	const target = width / height;
	let nearest = Infinity;
	let selected: PlateAsset = profile;
	for (const variant of profile.variants) {
		for (const ratio of variant.ratios) {
			const distance = Math.abs(ratio - target);
			if (distance < nearest) {
				nearest = distance;
				selected = variant;
			}
		}
	}
	return { ...profile, ...selected };
}

const variants: readonly VariantPreset[] = [
	{
		"family": "plate",
		"kind": "retro-tv",
		"name": "复古电视机",
		"effectId": "7447044440859873802",
		"resourceId": "7447044440859873802",
		"packageHash": "548f22047b7f7a55884c3b5efa25039d",
		"category": "39654",
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"loop": true,
		"variants": [
			{
				"filename": "9x16dianshi.mp4",
				"size": 1269450,
				"sha256":
					"5c1672d4c14876e392eb88d6e2bb4f79068babe7cf39e2719c70f7e0faa3df21",
				"textureWidth": 540,
				"textureHeight": 960,
				"fps": 24.0,
				"frames": 72,
				"behind": {
					"filename": "9x16dianshiMASK2.mp4",
					"size": 93446,
					"sha256":
						"50bbe99728dc8eb77a81458bae0d3fc4403e40a2eebea3955bb062abab8d59fd",
					"textureWidth": 540,
					"textureHeight": 960,
					"fps": 24.0,
					"frames": 72,
					"packed": false,
				},
				"ratios": [1.125 / 2.436, 9 / 16, 0.75],
			},
			{
				"filename": "dianshi.mp4",
				"size": 2154046,
				"sha256":
					"fabcfb2ae679cf6c40c9c55c42d878ce6d253f480431dd674d302cfbd94580ea",
				"textureWidth": 960,
				"textureHeight": 540,
				"fps": 25.0,
				"frames": 75,
				"behind": {
					"filename": "dianshiMASK2.mp4",
					"size": 98414,
					"sha256":
						"d725d69d5557ace490698d73ccb164343d738a6108a11c7ac038f28619b31ee5",
					"textureWidth": 960,
					"textureHeight": 540,
					"fps": 25.0,
					"frames": 75,
					"packed": false,
				},
				"ratios": [1, 4 / 3, 16 / 9, 1.85, 2, 2.35],
			},
		],
		"fps": 24.0,
		"frames": 72,
	},
	{
		"family": "plate",
		"kind": "sliding-grid",
		"name": "上下网格",
		"effectId": "7645224600573513022",
		"resourceId": "7645224600573513022",
		"packageHash": "562dbe426f612ce22cdbe1b8f581fcaf",
		"category": "7728",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"keyDuration": 3.03333333333333,
		"fps": 30.0,
		"frames": 91,
		"variants": [
			{
				"filename": "11.mp4",
				"size": 1106645,
				"sha256":
					"c3694bf612e3effde601861a7872869d7d9beea53c5c3dbade4511552a42aacb",
				"textureWidth": 1024,
				"textureHeight": 512,
				"ratios": [1],
			},
			{
				"filename": "169.mp4",
				"size": 1031256,
				"sha256":
					"b8dff25bf8de7431fb08b7e1714d711a0b1de87c2087a885bdaad1b2c41a0c73",
				"textureWidth": 1280,
				"textureHeight": 360,
				"ratios": [16 / 9, 2, 1.85, 2.35],
			},
			{
				"filename": "34.mp4",
				"size": 807856,
				"sha256":
					"473f9ff4aa80273797adfec6c4b54dafedefad4309481d8b31dca2182c8a3c3d",
				"textureWidth": 768,
				"textureHeight": 512,
				"ratios": [3 / 4],
			},
			{
				"filename": "43.mp4",
				"size": 1147955,
				"sha256":
					"16edced3a421903edb87f43d2edfc4554a681c3009ae9d7deffcd3fa6fd02c12",
				"textureWidth": 1280,
				"textureHeight": 480,
				"ratios": [4 / 3],
			},
			{
				"filename": "916.mp4",
				"size": 581993,
				"sha256":
					"d97902f150807c531d52343874c6dd833442848786e1e892d94a9e71ffe01813",
				"textureWidth": 576,
				"textureHeight": 512,
				"ratios": [1.125 / 2.436, 9 / 16],
			},
		],
	},
	{
		"family": "plate",
		"kind": "local-scan",
		"name": "局部扫描",
		"effectId": "7542829755444464921",
		"resourceId": "7542829755444464921",
		"packageHash": "752c3cb963bb05bbbf17b1990bb7737b",
		"category": "7728",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"cycleDuration": 2.96666666666667,
		"keyDuration": 5.0,
		"fps": 30.0,
		"frames": 150,
		"variants": [
			{
				"filename": "1-1.mp4",
				"size": 490133,
				"sha256":
					"f893ddaa71e074c6f6c37aaf7606a0dc58689a46ebe29dfe12efb6ba67bbd5f3",
				"textureWidth": 2160,
				"textureHeight": 1080,
				"ratios": [1],
			},
			{
				"filename": "1.85-1.mp4",
				"size": 705246,
				"sha256":
					"49faa074fc78fdc6d2cdd351cebc8727e068f4e7b7dfa73eb857123f435b8abb",
				"textureWidth": 3996,
				"textureHeight": 1080,
				"ratios": [1.85],
			},
			{
				"filename": "16-9.mp4",
				"size": 695301,
				"sha256":
					"435f48fa4db215fb7a9fc3e14573a909bb2bb3d9a8fee21ad46a12b2456c78be",
				"textureWidth": 3840,
				"textureHeight": 1080,
				"ratios": [16 / 9],
			},
			{
				"filename": "2-1.mp4",
				"size": 674472,
				"sha256":
					"38499db71e287aae817fc964e2c75ae90879e800c3223ef5e43a4cd0418e3e9e",
				"textureWidth": 4096,
				"textureHeight": 1024,
				"ratios": [2],
			},
			{
				"filename": "2.35-1.mp4",
				"size": 757115,
				"sha256":
					"61be3dd8fb5809c504157fff0847aab68439869d72af6f46aa40c0b2cb0547d2",
				"textureWidth": 5068,
				"textureHeight": 1080,
				"ratios": [2.35],
			},
			{
				"filename": "3-4.mp4",
				"size": 606033,
				"sha256":
					"457d29fc2373066bfa397fc40e6d93eba893c4fa0d336607cb6dc70a60a357b0",
				"textureWidth": 2160,
				"textureHeight": 1440,
				"ratios": [3 / 4],
			},
			{
				"filename": "4-3.mp4",
				"size": 612301,
				"sha256":
					"7e841095c93581acfef61aa2e8e72692240bd8f313666f47f727c3010954e493",
				"textureWidth": 2880,
				"textureHeight": 1080,
				"ratios": [4 / 3],
			},
			{
				"filename": "5.8.mp4",
				"size": 754519,
				"sha256":
					"eafb49e44cbf57760955c9250470b90ff96dec659c9eb017be6784739908c6b9",
				"textureWidth": 2160,
				"textureHeight": 2338,
				"ratios": [1.125 / 2.436],
			},
			{
				"filename": "9-16.mp4",
				"size": 786444,
				"sha256":
					"8a7ce89848a6ee4daea2e441e44cc47f896e5ec73e20e5a7299fa812999c6146",
				"textureWidth": 2160,
				"textureHeight": 1920,
				"ratios": [9 / 16],
			},
		],
	},
	{
		"family": "plate",
		"kind": "sniper-sight",
		"name": "狙击瞄准镜",
		"effectId": "7646344183413919038",
		"resourceId": "7646344183413919038",
		"packageHash": "4d1b3adc4e3e4d43f9883aeaed7c1ba3",
		"category": "39654",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"keyDuration": 5.0,
		"fps": 30.0,
		"frames": 150,
		"variants": [
			{
				"filename": "mask1-2.mp4",
				"size": 1787075,
				"sha256":
					"f37ba387d47d1e10779f2e126402c17d0bfc8564da711100d68e210c854116a8",
				"textureWidth": 1820,
				"textureHeight": 512,
				"ratios": [2.35, 1.85, 2, 16 / 9, 1, 4 / 3],
			},
			{
				"filename": "mask2-2.mp4",
				"size": 2005533,
				"sha256":
					"bd5ecafc370145d4b8de6d25185775789898e801f59dc64daf68f505b94fb4b5",
				"textureWidth": 1214,
				"textureHeight": 1080,
				"ratios": [3 / 4, 1.125 / 2.436, 9 / 16],
			},
		],
	},
	{
		"family": "plate",
		"kind": "ribbons-sweep",
		"name": "缤纷彩带",
		"effectId": "7445177785405936138",
		"resourceId": "7445177785405936138",
		"packageHash": "49fe057f7e5a957885af77038e7b61f7",
		"category": "7729",
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"keyDuration": 3.003003003003,
		"loop": true,
		"matte": "maximum",
		"fadeOut": [2.72, 2.88],
		"fps": 30.0,
		"frames": 90,
		"variants": [
			{
				"filename": "MA16-9.mp4",
				"size": 2959451,
				"sha256":
					"954634512d066f078495b1d58bb5b9a0d952d8283c1ab6a796856a40c97cc32b",
				"textureWidth": 720,
				"textureHeight": 404,
				"ratios": [16 / 9],
			},
			{
				"filename": "MA9-16.mp4",
				"size": 1410512,
				"sha256":
					"ea62fb9805db56dcf8605a6fd5d08a9186de143bb9909f7c7e851fe29154b24d",
				"textureWidth": 400,
				"textureHeight": 710,
				"ratios": [1, 9 / 16],
			},
		],
	},
	{
		"family": "plate",
		"kind": "magazine",
		"name": "日常杂志",
		"effectId": "7596986076703722777",
		"resourceId": "7596986076703722777",
		"packageHash": "f4ef862ac324f8e45f3916f5a83269c2",
		"category": "39654",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"loop": true,
		"layout": "frame",
		"fps": 25.0,
		"frames": 25,
		"variants": [
			{
				"filename": "11-2_1.mp4",
				"size": 151438,
				"sha256":
					"b7b82c3e37dc1967f9b29bfdbcc155aa56d766bb57293a677cd5436e533007d8",
				"textureWidth": 1200,
				"textureHeight": 600,
				"ratios": [1],
			},
			{
				"filename": "169-2_1.mp4",
				"size": 125800,
				"sha256":
					"b49e3a9595616af8a27461f363c4291c81c350a1cca03d2c9500f30bee799e3f",
				"textureWidth": 1600,
				"textureHeight": 450,
				"ratios": [16 / 9],
			},
			{
				"filename": "34-2_1.mp4",
				"size": 164522,
				"sha256":
					"e83bcc42750eb075244e5d3e9cf181be9f3be262e168634b0815c9008942e484",
				"textureWidth": 1200,
				"textureHeight": 800,
				"ratios": [3 / 4],
			},
			{
				"filename": "43-2_1.mp4",
				"size": 149829,
				"sha256":
					"d0c3dca8a7879b4e28c7f889a195b496884920669dc1cbe0efad3ececddf24a8",
				"textureWidth": 1600,
				"textureHeight": 600,
				"ratios": [4 / 3],
			},
			{
				"filename": "916-2_1.mp4",
				"size": 153495,
				"sha256":
					"66256ecc2557d86258865e1369589acd5b3eb24cc0ffd5067e0a2567f98471b7",
				"textureWidth": 1080,
				"textureHeight": 960,
				"ratios": [9 / 16],
			},
		],
	},
];

export const MULTI_PLATES: readonly PlatePreset[] = [
	...variants,
	...BORDER_PRESETS,
	...OVERLAY_PLATES,
].map((profile) => ({
	...profile,
	...profile.variants[0],
}));
