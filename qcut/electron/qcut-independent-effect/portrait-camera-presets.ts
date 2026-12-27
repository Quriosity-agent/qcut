import { PORTRAIT_REVERSALS } from "./portrait-reversal-presets.js";
export const PORTRAIT_CAMERAS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-camera",
		"effectId": "7399494953023360291",
		"name": "单向移动",
		"resourceId": "7221408305871065661",
		"packageHash": "ddadd6d5e4bc9848f3bf66465b13e47e",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.49,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 21992,
			"sha256":
				"55fc393f402c6d2341e9048acba697ba2d6346fa60a2d17aaced8a5f07f887ea",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7caa9dabf31b5e026f9b445e1c379afb",
					"shaderGLES",
					"853ec1bd44846beaa470fd903adf1b53.frag",
				],
				"size": 386,
				"sha256":
					"bc3fd8187c5d737931d8c6da127aac1923f063786a32297e36367e5bfc1b334a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"68c6991dd9b1eeab492254edf50678f1",
					"shaderGLES",
					"bd54e6793cf339cf6031b6e728ceae46.frag",
				],
				"size": 386,
				"sha256":
					"23ee559d6b0dce219ee9a637418820964aff6f5f6c00486c3418bf9b97df66c3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"dbf9f4362aa63834885771df9fa445d6",
					"shaderGLES",
					"8cd0e978aba781a91dae751f51b65ea6.frag",
				],
				"size": 790,
				"sha256":
					"28935c93221ba20d314e8415bebcaaeda0f568fb46c7576be3a8bb6bc8c34e1d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3aed0137859b84ad74dc9f7f90f85a8e",
					"shaderGLES",
					"e02929c5a4bdaa6994ad8c1751169b26.frag",
				],
				"size": 164,
				"sha256":
					"faa1a8aa5fc12bd1f79b0ad520da2dd2bb96961dda7a08af3848466d02a1db4d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"74f62f341aa924c9cbe1b8c6a3b2e194",
					"shaderGLES",
					"4f2420db4f0bba0a7bfc4adb49c99fda.frag",
				],
				"size": 754,
				"sha256":
					"860ab009c075d2ff868692d98e121e5da4124792ddd81cbbbfe8e229bec9fec9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1ab0ce170b282bc8d60dc79a115e3099",
					"shaderGLES",
					"fe5569dffb81bd66c4d8ae0aa63e4266.frag",
				],
				"size": 612,
				"sha256":
					"fe62bdf53624dd72be4581e485055b9f35b7845cdffde2583908149e474692e0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"833a7673bf1c3dd93a09d57dd9dbe423",
					"shaderGLES",
					"59902360a0037f53dbf24cf96b3aedcb.frag",
				],
				"size": 3349,
				"sha256":
					"e0af49725fd5fb40fc42547be7127242d91bde85445b95297884f76d59ef6eb2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"886608d5b0759d7fca251d4d7f2c39ad",
					"shaderGLES",
					"ae00e8f643da2f15cbfde166e9af975c.frag",
				],
				"size": 589,
				"sha256":
					"77f3d519003544a96d94b5d68c3f34a65117f4cf0c856ff5368c3abd69e5176e",
			},
		],
		"layout": "slide",
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-camera",
		"effectId": "7399494372300967202",
		"name": "失焦CCD",
		"resourceId": "7189438884340568633",
		"packageHash": "f0e41908b060dbae424b317b048a7bc8",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_number",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_soft",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.7,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3838,
			"sha256":
				"7780ddc0e862ece28fc6748343b5844ec20fbbcc704880e180ae7555f91fefbf",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bd6251685513ec4ecf3278ed528d4dcf",
					"shaderGLES",
					"88eb3ffa1bfecc2c0fc942382f8ecbc4.frag",
				],
				"size": 2060,
				"sha256":
					"01421503e85c3f51c1f71d450ca82025b830bdd99d6a3a4c67902313d33f3afa",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"85a30eaff2818a3f98b2a82af55fe6db",
					"shaderGLES",
					"370cc0354534b40c7d9935e6f653f94b.frag",
				],
				"size": 1946,
				"sha256":
					"73a85cf7d098dae9a37ecea917248cf6f6c1549b8b94b4958fcf0a7dca995689",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"249040344668f4a3159d58e381909320",
					"shaderGLES",
					"6eeacd9fa1bfe23d3d37659ab6eebcaf.frag",
				],
				"size": 1774,
				"sha256":
					"442424e93eda2579d0328f10dfa1978298100da8eaec61dab40841d16250fe03",
			},
			{
				"segments": [
					"AmazingFeatureFilter",
					"Library",
					"ShaderData",
					"6d45516c4142a7c93c7fcd447248893d",
					"shaderGLES",
					"632837ac97bcbc376b9ab7c94d743e9e.frag",
				],
				"size": 1368,
				"sha256":
					"95378d22162fcb172fa9a7ae033c994c070a7eb8a935422a2e48d542b1f7853b",
			},
			{
				"segments": [
					"AmazingFeatureFilter",
					"Library",
					"ShaderData",
					"32530962ab93556c860a27b1f6dcee8a",
					"shaderGLES",
					"236e7892cb0efdfa853151165116d7c5.frag",
				],
				"size": 400,
				"sha256":
					"1ecf759c3d117623f13f962a5230c89821cb824cf72dd34c4b9ef464c446d05b",
			},
			{
				"segments": [
					"AmazingFeatureFilter",
					"Library",
					"ShaderData",
					"a1c44bca75cee16b5607433a04469933",
					"shaderGLES",
					"5f6ba5e8d7dddf956d65ac05bb6ddaca.frag",
				],
				"size": 2023,
				"sha256":
					"3cd83c13c59bc4967ed7cf2253b2067ce86eba572025bbf99fd98e5d8e3e78df",
			},
			{
				"segments": [
					"AmazingFeatureFilter",
					"Library",
					"ShaderData",
					"8a940a599eba7620a3ca0b1729e6bbe2",
					"shaderGLES",
					"a1348af55ab345510ca4507b821cd497.frag",
				],
				"size": 3475,
				"sha256":
					"73f04899cd4cdc63b2fc50a2087a9d00eef14edd7346b57cc6d87bcd0bce6984",
			},
			{
				"segments": [
					"AmazingFeatureSoft",
					"Library",
					"ShaderData",
					"8cf2f1995f2344c403bc3f268ad12ded",
					"shaderGLES",
					"1021d1ad0bff100f41dccc93f69855ec.frag",
				],
				"size": 2087,
				"sha256":
					"75d8f74bead77cf85210604340d3d9c8966b919f81a62171ff3358e8b6a1b3e7",
			},
			{
				"segments": [
					"AmazingFeatureSoft",
					"Library",
					"ShaderData",
					"006dd6a32abee44453340a98efaddd6b",
					"shaderGLES",
					"6a2d0ddeccc2cbfaa5c24464851491b0.frag",
				],
				"size": 1552,
				"sha256":
					"e40c71846ef543a572682c6f57fc4e84df9edcc715ec659be55f5967e22cdb95",
			},
			{
				"segments": [
					"AmazingFeatureSoft",
					"Library",
					"ShaderData",
					"1c657edc713ece0edb6515be1fdb50f7",
					"shaderGLES",
					"a934260e98f20f11eebb61d1a61693e5.frag",
				],
				"size": 991,
				"sha256":
					"3821e7538597a186a8296a1c9ee3e88e6fe5bb699d436366f143bec1fb897cae",
			},
			{
				"segments": [
					"AmazingFeatureSoft",
					"Library",
					"ShaderData",
					"627f41a7d9420c6c9ba214726b21a457",
					"shaderGLES",
					"a23b751437de113ace97e12291cea6c3.frag",
				],
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeatureFilter", "image", "filter.png"],
				"size": 208622,
				"sha256":
					"8b417f5fa37ad93330c6b1c07d9c6c89758c9c0b274ffd521cad9087d5e58480",
				"width": 512,
				"height": 512,
			},
		],
		"layout": "defocus",
	},
	...PORTRAIT_REVERSALS,
] as const;
