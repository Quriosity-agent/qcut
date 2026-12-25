export interface MultiInputPreset {
	effectId: string;
	packageHash: string;
	name: string;
	count: number;
	defaultDurationMs: number;
	fill: "offset" | "once" | "loop";
	filterStart?: boolean;
	guardUs?: number;
	overlay?: { file: string; key: string; durationUs: number };
}
export const MULTI_INPUT_PRESETS: readonly MultiInputPreset[] = [
	{
		"effectId": "7548426771805343003",
		"defaultDurationMs": 4000,
		"packageHash": "1632ad16d83c33203cfe6d30d016ad67",
		"name": "多屏球形",
		"count": 10,
		"fill": "offset",
		"filterStart": true,
		"guardUs": 1,
	},
	{
		"effectId": "7584420975496760639",
		"defaultDurationMs": 3000,
		"packageHash": "926169e1a94371dfcee05eb28265fe54",
		"name": "回忆检索",
		"count": 9,
		"fill": "offset",
	},
	{
		"effectId": "7584010507246488838",
		"defaultDurationMs": 3000,
		"packageHash": "62796a352949ac11f812de6bf4cd957e",
		"name": "日历流逝",
		"count": 6,
		"fill": "offset",
	},
	{
		"effectId": "7589179163861339455",
		"defaultDurationMs": 3000,
		"packageHash": "152f6516d5279542e7f735f8c1478c09",
		"name": "3D旋转",
		"count": 10,
		"fill": "offset",
	},
	{
		"effectId": "7651847893602651416",
		"defaultDurationMs": 2500,
		"packageHash": "c0844a39de55ddd232dc3721fbafbcee",
		"name": "回忆拍立得",
		"count": 8,
		"fill": "once",
		"overlay": {
			"file": "images/vid_0.mp4",
			"key": "81B5BE5A-8A0B-4632-8933-4A4175A5B8F9",
			"durationUs": 2500000,
		},
	},
	{
		"effectId": "7565817836887690559",
		"defaultDurationMs": 6000,
		"packageHash": "4dbc488b5999909acd149852bccab809",
		"name": "星际穿越",
		"count": 8,
		"fill": "offset",
	},
	{
		"effectId": "7647033239089024280",
		"defaultDurationMs": 5000,
		"packageHash": "861581aeb1f412aad9306ee49ce16fcf",
		"name": "悬空展示",
		"count": 3,
		"fill": "loop",
	},
	{
		"effectId": "7545695536360246579",
		"defaultDurationMs": 3500,
		"packageHash": "1f16cf2fba5ef10166521ff75d15cb50",
		"name": "切牌",
		"count": 8,
		"fill": "offset",
		"filterStart": true,
	},
	{
		"effectId": "7603629365913586980",
		"defaultDurationMs": 3000,
		"packageHash": "b9f05b0838c24bcb359061c32bc760b8",
		"name": "环形切换",
		"count": 7,
		"fill": "offset",
		"guardUs": 1,
	},
	{
		"effectId": "7649657765509467416",
		"defaultDurationMs": 4000,
		"packageHash": "04d15382afc1126d6d30d8e95aa50a6f",
		"name": "立方向下",
		"count": 4,
		"fill": "once",
	},
	{
		"effectId": "7589171366734138660",
		"defaultDurationMs": 3000,
		"packageHash": "aed27a4db78e80af95305e8390da471a",
		"name": "挂历翻页",
		"count": 3,
		"fill": "offset",
	},
	{
		"effectId": "7637092312371187006",
		"defaultDurationMs": 3000,
		"packageHash": "9361ba630ed9839a8bb71902551eb2c8",
		"name": "圆角翻面",
		"count": 6,
		"fill": "once",
	},
	{
		"effectId": "7629238590526147865",
		"defaultDurationMs": 3000,
		"packageHash": "2e3051dd5329181d64053579d33c057c",
		"name": "循环翻页",
		"count": 8,
		"fill": "once",
	},
	{
		"effectId": "7587707773853388051",
		"defaultDurationMs": 3000,
		"packageHash": "29da51a2d28a74ca7ba258f5ecd55538",
		"name": "新年信封",
		"count": 3,
		"fill": "offset",
	},
];
