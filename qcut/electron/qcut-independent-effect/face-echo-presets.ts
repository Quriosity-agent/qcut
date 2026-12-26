import type { FaceEchoProfile } from "./face-echo.js";
import type { TextureSequence } from "./seek-stream.js";

export const FACE_TRACKS = [
	{
		"size": 2301,
		"sha256":
			"b7d47d5beb7608a6aa922bbbc222cafbebe959180fea13c10730dbffd253d4de",
	},
	{
		"size": 4205,
		"sha256":
			"a5098891d8eadabc94806f3df8ba102a2bd414808775423f3839236042eaec96",
	},
	{
		"size": 5346,
		"sha256":
			"e564245d34af93427d75739147fee17891bec28862624811ebce59e5c6353a89",
	},
	{
		"size": 1131,
		"sha256":
			"80486e7079b1872015942a83ed13250eb859648fe5a18c3d30e64ebdbcf5db2b",
	},
	{
		"size": 1517,
		"sha256":
			"81bc47b2bda7d39e899d564d36f41c9c8f4f8659efd20765c5d77e2acd560bd2",
	},
	{
		"size": 4962,
		"sha256":
			"f08ba14c7a28d8ef3e8157234da2a59c4c40ef9bd2fa1d85c4500b338a7e1464",
	},
	{
		"size": 6340,
		"sha256":
			"e9426de58b2cc6931a47d73cfbcd0d45a3240d3ff65a25e285f70ea8e7097219",
	},
	{
		"size": 6141,
		"sha256":
			"5a4af85704b7f8791629027e74e4a58963038565a45a18bbc799b621cb947817",
	},
	{
		"size": 360,
		"sha256":
			"889e9638b3dc321478e7105631a8d44da02c4567fd62ab61b634bf0a8a8810ff",
	},
] as const;

function image({
	prefix,
	size,
	sha256,
}: {
	prefix: "Fx" | "MASK" | "filter";
	size: number;
	sha256: string;
}): TextureSequence {
	const edge = prefix === "filter" ? 512 : 400;
	return {
		fps: 1,
		rgbaAlpha: prefix === "Fx",
		strips: [
			{
				directory: "AmazIngFeature/image",
				prefix,
				digits: 1,
				width: edge,
				height: edge,
				frames: 1,
				size,
				sha256,
				singleFile: true,
			},
		],
	};
}

const backdrop: TextureSequence = {
	"fps": 16,
	"strips": [
		{
			"directory": "AmazIngFeature/seq/hearts_flow_bg",
			"prefix": "hearts_flow_bg_",
			"digits": 3,
			"width": 512,
			"height": 512,
			"frames": 64,
			"size": 691244,
			"sha256":
				"017cff6901abf5fbeacf46783cbffbfda6ad5ae2ef91d91903dfff5979c67b2a",
		},
	],
	"paletteAlpha": true,
};
const winterGrade = image({
	"prefix": "filter",
	"size": 190957,
	"sha256": "72f99ea51dd302604e0569b1723f029e44bed2a24ba508e6acfb5c6100aeeb0a",
});
const controls = {
	family: "face-prop",
	kind: "face-echo",
	defaultDurationMs: 3000,
	slider: "effects_adjust_size",
	defaultValue: 0.35,
	secondarySlider: "effects_adjust_vertical_shift",
	secondaryDefault: 0.5,
	requiresMatte: false,
} as const;

const drift = {
	...controls,
	motion: "drift",
	category: "34204",
	extraControls: [
		{ "key": "effects_adjust_horizontal_shift", "defaultValue": 0.5 },
		{ "key": "effects_adjust_speed", "defaultValue": 0.5 },
		{ "key": "effects_adjust_background_animation", "defaultValue": 1 },
		{ "key": "effects_adjust_filter", "defaultValue": 1 },
	],
} as const;
export const FACE_ECHO_PROFILES: readonly FaceEchoProfile[] = [
	{
		...drift,
		name: "爱心泡泡",
		effectId: "7399498631331581199",
		resourceId: "7055592805174874632",
		packageHash: "ff8415139c4bbc30da19828e059262b5",
		vip: true,
		streams: [
			image({
				"prefix": "Fx",
				"size": 46418,
				"sha256":
					"eec5f3d60142d03236f52ff3a233436da922ec95b7b2810ad4ddada2c153c179",
			}),
			image({
				"prefix": "MASK",
				"size": 7338,
				"sha256":
					"1bee6d8f0f9319bf1c2e5a2790b42fa1ee08ead8e028613ba3de8cf5b4563591",
			}),
			image({
				"prefix": "filter",
				"size": 296799,
				"sha256":
					"9ae3e013ee4495a3fe4c4510206aac5d1f9b9b60e1c6c37fcc3677c517ed5817",
			}),
			backdrop,
		],
	},
	{
		...drift,
		name: "圣诞小熊",
		effectId: "7399498294692531496",
		resourceId: "7175084803874624061",
		packageHash: "155853315226abcb193219af4e7b46cf",
		vip: false,
		streams: [
			image({
				"prefix": "Fx",
				"size": 36276,
				"sha256":
					"7a97725df4f05e0c577ec17115183492c05d9df3715a9e8494b2d5be0710836f",
			}),
			image({
				"prefix": "MASK",
				"size": 6881,
				"sha256":
					"583b2c34ddb7c4700296d177cb5a7210e59a0b043bd914db8eb7cb3d261aa0f1",
			}),
			winterGrade,
			backdrop,
		],
	},
	{
		...drift,
		name: "圣诞铃铛",
		effectId: "7399497955117518080",
		resourceId: "7175084694940160568",
		packageHash: "ffd7a0901964ba74152aa2e3adabf791",
		vip: false,
		streams: [
			image({
				"prefix": "Fx",
				"size": 33174,
				"sha256":
					"52d518ba01310b5b3193e0847035b689d42edc1594703cfd34baa62ada1d99d0",
			}),
			image({
				"prefix": "MASK",
				"size": 5819,
				"sha256":
					"c49c3283114afc1cf8da67df3c49e8c257bdcff918275e6661f42660216e1f7e",
			}),
			winterGrade,
			backdrop,
		],
	},
	{
		...drift,
		name: "多屏圣诞树",
		effectId: "7399498433599507764",
		resourceId: "7175084576950194725",
		packageHash: "2713e4131e63cdfba16a7a063c052666",
		vip: false,
		streams: [
			image({
				"prefix": "Fx",
				"size": 37863,
				"sha256":
					"3e38b5b22a4995ba5d78ae8a4148305c71b002ad5f45609e53fd80b1625ed1dd",
			}),
			image({
				"prefix": "MASK",
				"size": 6965,
				"sha256":
					"0cb12dfff8d6e5887bbb42a589958f64c782dd555f157fee4a41fb87d5895991",
			}),
			winterGrade,
			backdrop,
		],
	},
	{
		...controls,
		motion: "orbit",
		category: "31759",
		extraControls: [
			{ "key": "effects_adjust_horizontal_shift", "defaultValue": 0.4 },
			{ "key": "effects_adjust_speed", "defaultValue": 0.5 },
			{ "key": "effects_adjust_background_animation", "defaultValue": 1 },
		],
		name: "分头行动",
		effectId: "7395461414279761187",
		resourceId: "7065570293552517646",
		packageHash: "7bc0bc7720d303eff41dd41c1aa63c28",
		vip: false,
		streams: [
			image({
				"prefix": "Fx",
				"size": 29908,
				"sha256":
					"fb403b416bbf869eb9a06b472a682d5b5d4f6e572b6840ae11638c0e5b4a0cba",
			}),
			image({
				"prefix": "MASK",
				"size": 4349,
				"sha256":
					"858239342046c8e56b913314a6084f688eb9bc258ae9fc47f84b5f5f203fb9e3",
			}),
		],
	},
];
