import type { PresetControls } from "./animated-presets.js";
export interface PlatePreset extends PresetControls {
	family: "plate";
	kind: string;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	filename: string;
	size: number;
	sha256: string;
	textureWidth: number;
	textureHeight: number;
	fps: number;
	frames: number;
	packed: boolean;
}
export const PLATE_PRESETS: readonly PlatePreset[] = [
	{
		"family": "plate",
		"kind": "drifting-hearts",
		"name": "爱心飘动",
		"effectId": "7640063919083638078",
		"resourceId": "7640063919083638078",
		"packageHash": "2ccff1bbc15f4ae28050bd6eedac0adb",
		"category": "7729",
		"filename": "love.mp4",
		"size": 375647,
		"sha256":
			"93762fac756eceb37329f2641cdafaa9b32c037d56cba5dfe9576b2654e9de77",
		"textureWidth": 512,
		"textureHeight": 512,
		"fps": 24,
		"frames": 72,
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "plate",
		"kind": "firework-halo",
		"name": "烟花光晕",
		"effectId": "7445177785410130469",
		"resourceId": "7445177785410130469",
		"packageHash": "947ce77334e34be7c1747c3d3aab9dc5",
		"category": "7729",
		"filename": "pre11.mp4",
		"size": 4182370,
		"sha256":
			"a7060845d9b1bf61ecdeb1760cd12024e900a2fdba587d302ffbc4e3dc7895f8",
		"textureWidth": 600,
		"textureHeight": 600,
		"fps": 25,
		"frames": 75,
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "plate",
		"kind": "dandelion",
		"name": "蒲公英飞絮",
		"effectId": "7620400405922516249",
		"resourceId": "7620400405922516249",
		"packageHash": "42d910cd52c81088069812c19a61fb37",
		"category": "7734",
		"filename": "960.mp4",
		"size": 5218024,
		"sha256":
			"279c0e613c861e9bd9bd76bce6b290f9b9516d0ff66e5181eb7f765dd76a8db3",
		"textureWidth": 960,
		"textureHeight": 960,
		"fps": 30,
		"frames": 90,
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "plate",
		"kind": "smoke-burst",
		"name": "爆炸黑雾",
		"effectId": "7664887132720237862",
		"resourceId": "7664887132720237862",
		"packageHash": "3c6cc76707c870e88fd435b4f135a1c0",
		"category": "38510",
		"filename": "123123.mp4",
		"size": 1792843,
		"sha256":
			"d5b446ce64a4fbc53e34ae05d7c62cd84480f15c4eecf04629deb0a229695a04",
		"textureWidth": 2160,
		"textureHeight": 1080,
		"fps": 30,
		"frames": 69,
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "plate",
		"kind": "black-cloth",
		"name": "黑布拉开",
		"effectId": "7664887437470043402",
		"resourceId": "7664887437470043402",
		"packageHash": "f7b93d009d090140c71fe47593b7051e",
		"category": "7728",
		"filename": "123123.mp4",
		"size": 931260,
		"sha256":
			"6c7e3f28f18578f254eacdaca0dd4dcf4782697613e80e07748acacc2aa733b7",
		"textureWidth": 2160,
		"textureHeight": 1080,
		"fps": 30,
		"frames": 78,
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "plate",
		"kind": "floating-dust",
		"name": "粒子漂浮",
		"effectId": "7633726849016761606",
		"resourceId": "7633726849016761606",
		"packageHash": "eb5c81612d8bb7595bb273b1b79d3151",
		"category": "39547",
		"filename": "1.mp4",
		"size": 811072,
		"sha256":
			"e80fac6f4383c5b804de0b5ae9eb7775aec11e2298e54025bc4cd97a95344505",
		"textureWidth": 1280,
		"textureHeight": 720,
		"fps": 30,
		"frames": 90,
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
];
