import { WARP_OVERLAYS } from "./warp-overlay-presets.js";
import type { WarpProfile } from "./warp-asset.js";
export const FACE_WARPS: readonly WarpProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7566984654864239934",
		"name": "蛇精脸",
		"resourceId": "7566984654864239934",
		"packageHash": "1a1103fc57a0d724a65f2a0d8044e1ec",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"input": 101,
		"boundary": {
			"size": 101318,
			"sha256":
				"cc901eb330391f09ad8a74a893dea2a0023bf82eb7a888be65766cd8b592e8bb",
		},
		"organ": {
			"size": 52187,
			"sha256":
				"3cb8e190accd2da599c99e7c1e04b1982b7342940ad8c9ff35916ed7b463682f",
		},
		"gain": 1.96,
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7552106064024751384",
		"name": "大嘴猴",
		"resourceId": "7552106064024751384",
		"packageHash": "b50f85555731ddf8a1d134b0c1e95400",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"input": 102,
		"boundary": {
			"size": 60410,
			"sha256":
				"3cbaab582cf35a5847ab6c2a54101c14ee7bfe5588cea78742dd522132edad04",
		},
		"organ": {
			"size": 45659,
			"sha256":
				"9cb1f18010b31915bd9d10c3e98aecefedb8e55e25f3ebf8817497103cca4389",
		},
		"gain": 0.8649,
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7548648541548318014",
		"name": "小胖子",
		"resourceId": "7548648541548318014",
		"packageHash": "f91cf2e5517fe744c0f764994c40a3e6",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"input": 170,
		"boundary": {
			"size": 99326,
			"sha256":
				"f40529986f342ff38db3627600a48455861b724ac238b258a712f35b07c11f81",
		},
		"organ": {
			"size": 52559,
			"sha256":
				"de30a77ff8059916bac4b85cc2872b79a958823e3156e8270907593568f53c7c",
		},
		"gain": 1.98,
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7567206968247766296",
		"name": "面部压缩",
		"resourceId": "7567206968247766296",
		"packageHash": "52e1ea42b8e4aa4a4223e1735e8e267c",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"input": 306,
		"boundary": {
			"size": 50978,
			"sha256":
				"ec08b65cd28957caa696fd353e98607cb9287e752bbb9ee183e2589df4ab880c",
		},
		"organ": {
			"size": 44075,
			"sha256":
				"57e9d78cf2807a7afbb954d11d9d0edc9d2bfd85c6dd354b58e16c3d87ace06f",
		},
		"gain": 2,
		"compression": true,
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7554354777866505497",
		"name": "虚弱",
		"resourceId": "7554354777866505497",
		"packageHash": "81e6d3d4821f071a21a7560e939a455c",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.44,
		"input": 127,
		"boundary": {
			"size": 59126,
			"sha256":
				"a28d0a02a57f720545ba12a0ce159e802098c82c51f8e45435a126903d27b40f",
		},
		"organ": {
			"size": 33227,
			"sha256":
				"cf34cdd4cfc3769cee6504e266a715c656feb3810b520b9b9f34666a33c51bd3",
		},
		"gain": 1.92,
		"skin": {
			"name": "hese.jpg",
			"gain": 1.4,
			"sha256":
				"ba99417ce9ce066875daf76c7bd933023541a02fbe9f8bc83dd765bc53574dd2",
			"size": 116027,
		},
		"streams": [],
	},
	...WARP_OVERLAYS,
];
