import { BODY_JOINTS } from "./body-joint-presets.js";
import { BODY_MATERIALS } from "./body-anchor-assets.js";
const anchor = {
	family: "portrait-effect",
	kind: "body-anchor",
	category: "34204",
	defaultDurationMs: 3000,
	requiresMatte: true,
} as const;
const shiftAndSize = {
	slider: "effects_adjust_vertical_shift",
	defaultValue: 0.5,
	secondarySlider: "effects_adjust_size",
	secondaryDefault: 0.5,
	extraControls: [{ key: "effects_adjust_color", defaultValue: 1 }],
} as const;
const timedShift = {
	slider: "effects_adjust_speed",
	defaultValue: 0.33,
	secondarySlider: "effects_adjust_vertical_shift",
	secondaryDefault: 0.5,
	extraControls: [
		{ key: "effects_adjust_size", defaultValue: 0.5 },
		{ key: "effects_adjust_color", defaultValue: 1 },
	],
} as const;
const colorOnly = {
	slider: "effects_adjust_color",
	defaultValue: 1,
} as const;
const timedSize = {
	slider: "effects_adjust_speed",
	defaultValue: 0.33,
	secondarySlider: "effects_adjust_size",
	secondaryDefault: 0.5,
	extraControls: [{ key: "effects_adjust_color", defaultValue: 1 }],
} as const;
const timedColor = {
	slider: "effects_adjust_speed",
	defaultValue: 0.33,
	secondarySlider: "effects_adjust_color",
	secondaryDefault: 1,
} as const;

export const BODY_ANCHORS = [
	...BODY_JOINTS,
	{
		...anchor,
		...shiftAndSize,
		...BODY_MATERIALS.butterfly,
		layout: "butterfly",
		name: "蝴蝶翅膀",
		effectId: "7399498424015392052",
		resourceId: "6999567409677865486",
		packageHash: "e61f43d35dc77c4d137ced7094980c3d",
		vip: true,
		rig: {
			anchor: 1,
			size: 0.7,
			shift: -0.04,
			start: 0.2,
			rest: [0, 0, 0.97638889],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/7-wings",
						prefix: "7-wings_",
						digits: 5,
						width: 250,
						height: 214,
						frames: 18,
						size: 983961,
						"sha256":
							"dd2c949cba51f285f53eee34fa659cbfb62c9fada4d78341387bca6058b90545",
					},
				],
			},
		],
	},
	{
		...anchor,
		...shiftAndSize,
		...BODY_MATERIALS.angel,
		layout: "angel",
		name: "天使翅膀",
		effectId: "7399498761619115279",
		resourceId: "6999514637767021070",
		packageHash: "e12b1cc7035fe0c8b1e87cf4804a87ec",
		vip: true,
		rig: {
			anchor: 0,
			size: 1.2,
			shift: 0,
			start: 0,
			rest: [0.00625, 0.6375, 0.97638889],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/1-wingss_2",
						prefix: "1-wingss_",
						digits: 5,
						width: 300,
						height: 300,
						frames: 32,
						size: 3108891,
						"sha256":
							"d680f2e7521cb8d98b846b9a89e0e1dfdfb5a11e2263acecc9f39c9d7f34a039",
					},
				],
			},
		],
	},
	{
		...anchor,
		...timedShift,
		...BODY_MATERIALS.spark,
		layout: "spark",
		name: "爱心焰火",
		effectId: "7399498696192314639",
		resourceId: "6999550440639566350",
		packageHash: "d8944a6bcfa24b8dfd9a8715b0fafd1e",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: -0.37,
			start: 0.5,
			rest: [0, 0, 0.8215],
		},
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "cleanAvatar3D/seq/aixin",
						prefix: "aixin_",
						digits: 5,
						width: 250,
						height: 250,
						frames: 22,
						size: 911409,
						"sha256":
							"05218af8e52077e58b6c15afa60fb726709305ae65257d1a33af40f2dbae8c46",
						startIndex: 151,
					},
				],
			},
		],
	},
	{
		...anchor,
		...shiftAndSize,
		...BODY_MATERIALS.halo,
		category: "34203",
		layout: "halo",
		name: "光环 I",
		effectId: "7399498147824667904",
		resourceId: "6999584193848021535",
		packageHash: "6cb40d712d93704f0cb4b8a137dd124c",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: -0.42,
			start: 0.2,
			rest: [0, 0, 0.9625],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/8-xuanzhuan2",
						prefix: "8-xuanzhuan1_",
						digits: 5,
						width: 125,
						height: 125,
						frames: 30,
						size: 383982,
						"sha256":
							"08958b0e8095f826ea749af26643aced1a2e82da8a93d3361d30cb3c629e93e1",
					},
				],
			},
		],
	},
	{
		...anchor,
		...colorOnly,
		...BODY_MATERIALS.demon,
		layout: "demon",
		name: "恶魔之翼",
		effectId: "7399498049279610112",
		resourceId: "7008049313305596446",
		packageHash: "b14adf0ad701a1302836d81462fb2e2a",
		vip: true,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: 0,
			start: 0,
			rest: [-0.009375, 0.259375, 0.92109375],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/5-wings_6",
						prefix: "5-wings_",
						digits: 5,
						width: 500,
						height: 500,
						frames: 14,
						size: 396951,
						"sha256":
							"e584988c08f1dbc7a420baa51eb3abae569749b4997490e3a560385f4f3d0f23",
						startIndex: 108,
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		...anchor,
		...colorOnly,
		...BODY_MATERIALS.flame,
		layout: "flame",
		name: "火焰翅膀 II",
		effectId: "7399499286657895680",
		resourceId: "7007998245511107108",
		packageHash: "133b96bd71d635972fdf5d8d8b79787d",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: 0,
			start: 0,
			rest: [0.040625, 0.278125, 0.93984375],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/3-fire",
						prefix: "3-fire_",
						digits: 5,
						width: 400,
						height: 400,
						frames: 32,
						size: 490880,
						"sha256":
							"d4fb7840d1bc3b14cd0478a1ef4683ccb4461ac7e58770ea9a20f1c27ee55731",
						startIndex: 68,
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		...anchor,
		...timedSize,
		...BODY_MATERIALS.sun,
		layout: "sun",
		name: "太阳神",
		effectId: "7399498565124508962",
		resourceId: "7009186849444860453",
		packageHash: "9c009ca6bf736eba0dd3152bb863fc6d",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.5,
			shift: 0.3,
			start: 0,
			rest: [-0.00625, 0.44092, 1],
		},
		streams: [
			{
				fps: 20,
				strips: [
					{
						directory: "cleanAvatar3D/seq/yuanquan",
						prefix: "yuanquan_",
						digits: 5,
						width: 598,
						height: 598,
						frames: 29,
						size: 874521,
						"sha256":
							"b1f40bcb21f0c389dda16ff0ea3770c3cbe7792ff364d044b10d5c280f7a3576",
						startIndex: 120,
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		...anchor,
		...timedColor,
		...BODY_MATERIALS.blaze,
		layout: "blaze",
		name: "火焰翅膀 I",
		effectId: "7399498922764324111",
		resourceId: "7009186539762618910",
		packageHash: "75fb63ff79a6134cd22720a6e35b8836",
		vip: false,
		rig: {
			anchor: 1,
			size: 1.8,
			shift: 0.3,
			start: 0,
			rest: [-0.04375, 0.390625, 0.93135],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/5-wings1",
						prefix: "5-wings1_",
						digits: 5,
						width: 500,
						height: 500,
						frames: 22,
						size: 399185,
						"sha256":
							"16983f856b4db0678cb052bbd3f80ddbdae11017dce909a41dcbabdaf0470b9f",
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		...anchor,
		...timedShift,
		...BODY_MATERIALS.heart,
		layout: "heart",
		name: "动感爱心",
		effectId: "7399498793206418723",
		resourceId: "6998039666024780318",
		packageHash: "92fb67984ce33a4b70d3918dbeea8706",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: 0,
			start: 0.5,
			rest: [0.00625, 0.35, 0.97638889],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/4-xin1",
						prefix: "4-xin1_",
						digits: 5,
						width: 201,
						height: 252,
						frames: 17,
						size: 971709,
						"sha256":
							"e617c32e0acf0c2df406ec2c543eb221aea6843d53d61fea3876048a71827394",
						startIndex: 98,
					},
				],
			},
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/5-star",
						prefix: "5-star_",
						digits: 5,
						width: 87,
						height: 74,
						frames: 12,
						size: 97570,
						"sha256":
							"821c11c1890e2dd6450b4e0ada82c285d86b39ec4c549289f0caa5041859fb6b",
						startIndex: 116,
					},
				],
			},
		],
	},
	{
		...anchor,
		...timedSize,
		...BODY_MATERIALS.totem,
		layout: "totem",
		name: "图腾",
		effectId: "7399498893894995240",
		resourceId: "6999820560528052743",
		packageHash: "006d822d0f49a4e20e539d18ed6cda96",
		vip: false,
		rig: {
			anchor: 1,
			size: 0.8,
			shift: -0.37,
			start: 0.5,
			rest: [0, 0, 0.89140625],
		},
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/9-huan_2",
						prefix: "9-huan_",
						digits: 5,
						width: 200,
						height: 200,
						frames: 45,
						size: 730915,
						"sha256":
							"cb587ec6e474d1f2b7d6200bf729528e1a403fc99517db230b8deb4cc819abc9",
					},
				],
			},
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/9-xian_2",
						prefix: "9-xian_",
						digits: 5,
						width: 180,
						height: 320,
						frames: 12,
						size: 720249,
						"sha256":
							"3c4830e8ff5819fe72e0008314560278835716d4088481cbab4edd0740d30bdd",
					},
				],
			},
		],
	},
] as const;
export type BodyAnchor = (typeof BODY_ANCHORS)[number];
