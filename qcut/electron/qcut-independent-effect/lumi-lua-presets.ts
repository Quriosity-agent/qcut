export const LUMI_LUA_PRESETS = [
	{
		family: "seek",
		kind: "lumi-torch",
		name: "手电打光",
		effectId: "7576890455414082841",
		resourceId: "7576890455414082841",
		packageHash: "cca4c5a7614224fd0d7b38e1d9d8ebc5",
		category: "39654",
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
		fragment: {
			file: "AmazingFeature/effects/LumiRadialWipe/xshader/shaderLib/shaderGLES/110ab972ab7d250e6f1caf63dada6cab.frag",
			size: 1460,
			sha256:
				"99c6c01848fe8b5224aef1ef6d22d614ffcba2c4900d82f569a058b0e79025e2",
		},
		stages: [
			{
				file: "AmazingFeature/effects/LumiRadialWipe/xshader/shaderLib/shaderGLES/ec1d58d245c0aad66886822fc244f6a7.frag",
				size: 1220,
				sha256:
					"b38785a895d43382c81dba384551a175672ca605d3c7a8292c3db87d227c0262",
			},
		],
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 3231,
			sha256:
				"3ad3a61be2bea8fb9a51e314647fe2a0ae2eed0c76e07b918ab49c9a18dc5bdd",
		},
		textures: [],
	},
	{
		family: "seek",
		kind: "lumi-negative",
		name: "色彩反转",
		effectId: "7603658824003636505",
		resourceId: "7603658824003636505",
		packageHash: "833341027adcdcfe9eba2165ac322f18",
		category: "39654",
		vip: true,
		slider: "effects_adjust_color",
		defaultValue: 0.05,
		secondarySlider: "effects_adjust_intensity",
		secondaryDefault: 0.05,
		fragment: {
			file: "AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
			size: 11694,
			sha256:
				"3b8220ecc6534d97967df63d0ce552bcc92081afcde71c7578d0390fdda98788",
		},
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 3387,
			sha256:
				"a2e9988fe31e088d09cbde010dfcbe66a8ff2b501c05efa43e44c2cb42f8640f",
		},
		textures: [],
	},
	{
		family: "seek",
		kind: "lumi-countdown",
		name: "毛绒倒计时",
		effectId: "7582444630164311358",
		resourceId: "7582444630164311358",
		packageHash: "1822beef5f2841e654805e42ba418dc2",
		category: "39654",
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0.5,
		fragment: {
			file: "AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			size: 3669,
			sha256:
				"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
		},
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 28144,
			sha256:
				"43d803f462498ef2047d08c29be1975ef51856d5caddcaee71d0b75b406f514c",
		},
		textures: [
			{
				file: "AmazingFeature/resource/images/3.png",
				size: 335193,
				sha256:
					"cc2183145f356704aa2ae2fff4ddfc68f122a041f5b5c40d73c01709224345ac",
				name: "digit3",
				width: 701,
				height: 701,
			},
			{
				file: "AmazingFeature/resource/images/2.png",
				size: 351867,
				sha256:
					"487fc7098d582ea48291c6874b3c48626d5bc621233bae4d5ed2e5a475e303b4",
				name: "digit2",
				width: 701,
				height: 701,
			},
			{
				file: "AmazingFeature/resource/images/1.png",
				size: 252801,
				sha256:
					"7162e36ccf5ba9c602148ef2554e0f2a086dfcdc753e8b1a3428ae5806a86ca7",
				name: "digit1",
				width: 701,
				height: 701,
			},
		],
	},
	{
		family: "seek",
		kind: "lumi-horse",
		name: "马上发财",
		effectId: "7599221054124461336",
		resourceId: "7599221054124461336",
		packageHash: "ca5b143ebb6ca534bd88b8b336021cda",
		category: "39654",
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0.5,
		fragment: {
			file: "AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			size: 3669,
			sha256:
				"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
		},
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 33172,
			sha256:
				"164d4b8e6d08059a47fbb4128d409a0bf3877674efd56f99a082988a3cf0f7d4",
		},
		textures: [
			{
				file: "AmazingFeature/resource/images/kuang9-16.png",
				size: 691918,
				sha256:
					"c9c879bf6e8e125ea80cab6c3906a30ed2d8cbcf3f46132dc19dd1e8b223bec9",
				name: "shape00",
				width: 563,
				height: 1000,
			},
			{
				file: "AmazingFeature/resource/images/9-16-1.png",
				size: 83665,
				sha256:
					"81d785a2d7e0dafd63d2572c823362fb0eb61f1ce49482319414df39ae656313",
				name: "shape01",
				width: 563,
				height: 1000,
			},
			{
				file: "AmazingFeature/resource/images/9-16-2.png",
				size: 85742,
				sha256:
					"fb613be6d355c54ef7e9138758eb16d4e95d97e0666a68043d09de9fc8400f3b",
				name: "shape02",
				width: 563,
				height: 1000,
			},
			{
				file: "AmazingFeature/resource/images/kuang3-4.png",
				size: 779853,
				sha256:
					"0f06e116c88f2373e29f42df312a2d3c3f33781d1f9bb5dbc9543ea26604926e",
				name: "shape10",
				width: 675,
				height: 900,
			},
			{
				file: "AmazingFeature/resource/images/3-4-1.png",
				size: 101802,
				sha256:
					"f8fa4451e4906dc9ff36856fd11a02d40fb7400f5a49a5737023787332d3dab4",
				name: "shape11",
				width: 750,
				height: 1000,
			},
			{
				file: "AmazingFeature/resource/images/3-4-2.png",
				size: 106329,
				sha256:
					"828f9c24091a765e1aedd7d6c7c9a856a0b713a718d1891754562a9e3edf21df",
				name: "shape12",
				width: 750,
				height: 1000,
			},
			{
				file: "AmazingFeature/resource/images/kuang1-1.png",
				size: 745909,
				sha256:
					"a9079d5104b1536e775743529cb854ce84ad80972b1c72a930636d81c3025df9",
				name: "shape20",
				width: 800,
				height: 800,
			},
			{
				file: "AmazingFeature/resource/images/11-1.png",
				size: 74505,
				sha256:
					"1d5281707864dc56477a58df21574c7eeb84c6a395d34b79a222970e2d073b29",
				name: "shape21",
				width: 720,
				height: 720,
			},
			{
				file: "AmazingFeature/resource/images/11-2.png",
				size: 76441,
				sha256:
					"75c013bbff7ae73da768f743d7f39b07143b45f1cc9d4ca6ebae1f663f117d5a",
				name: "shape22",
				width: 720,
				height: 720,
			},
			{
				file: "AmazingFeature/resource/images/kuang4-3.png",
				size: 808273,
				sha256:
					"d67b3ed15568a8e8cf08329b91a809b618d2431d1eb6c0901483f53d929818e7",
				name: "shape30",
				width: 1000,
				height: 750,
			},
			{
				file: "AmazingFeature/resource/images/4-3-1.png",
				size: 81898,
				sha256:
					"d6c4a0e89686521473fe21b61daf9b26bafa754396e9eb0ca5cd57265d654ae4",
				name: "shape31",
				width: 1000,
				height: 750,
			},
			{
				file: "AmazingFeature/resource/images/4-3-2.png",
				size: 82964,
				sha256:
					"075d2236055ddb5a4dd87278347ead73385f8a8bb5bf460da69321a4b7fc57b6",
				name: "shape32",
				width: 1000,
				height: 750,
			},
			{
				file: "AmazingFeature/resource/images/kuang16-9.png",
				size: 561236,
				sha256:
					"b8c9c8d35ddee2514dcb05b9ad5c54cc398abe1e1affa037032ff5deb56ae0d3",
				name: "shape40",
				width: 1000,
				height: 563,
			},
			{
				file: "AmazingFeature/resource/images/16-9-1.png",
				size: 143860,
				sha256:
					"6c0f836320e59c670c1f410c8c73c0988366dfad449c0147b84343bcb6214c60",
				name: "shape41",
				width: 1920,
				height: 1080,
			},
			{
				file: "AmazingFeature/resource/images/16-9-2.png",
				size: 147349,
				sha256:
					"967ddef75d4769e3c0ede4d0abb71e6fbab70a4186858f92d765cbfeb6cd6d57",
				name: "shape42",
				width: 1920,
				height: 1080,
			},
		],
	},
] as const;
export type LumiLuaKind = (typeof LUMI_LUA_PRESETS)[number]["kind"];
