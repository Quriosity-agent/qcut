import type { GlossProfile } from "./face-gloss.js";
export const SNOW_PROFILE: GlossProfile = {
	"family": "face-prop",
	"kind": "face-gloss",
	"layout": "snow",
	"effectId": "7399498426104188160",
	"name": "雪花眼泪",
	"resourceId": "7174694873897898553",
	"packageHash": "d55015834cc9ddbbd9c84fabe42355ca",
	"category": "34205",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.85,
	"secondarySlider": "effects_adjust_filter",
	"secondaryDefault": 1,
	"extraControls": [
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.2,
		},
		{
			"key": "effects_adjust_sharpen",
			"defaultValue": 0.25,
		},
	],
	"mesh": {
		"segments": ["AmazingFeature2999", "mesh", "face3d.mesh"],
		"sha256":
			"cb86286ecf0b257e0e8ce7dadd3d3537717198491a6aa623bef74b5bdc396a0a",
		"size": 147766,
	},
	"eye": {
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"eyePartFaceU_V2_xixs_1670245482.mesh",
		],
		"sha256":
			"caa1d39fd9c836088ed5a549c61bac492d768a99dbbb23cd107f46629a891006",
		"size": 35241,
	},
	"face": {
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"maskV2FaceU_V2_zftr_1670245482.mesh",
		],
		"sha256":
			"23587e7ed96045b26ad058f85c0630e976d8eb0f998111ca9f7af052df2c83fa",
		"size": 45481,
	},
	"material": {
		"segments": ["AmazingFeature2999", "material", "face3d.material"],
		"sha256":
			"9b12b8718258763c4d7b84ee565494e9dc0bfe300651e24aa70515d8b2d914ef",
		"size": 2125,
	},
	"script": {
		"segments": ["AmazingFeature2999", "lua", "FaceMakeup3DMask.lua"],
		"sha256":
			"05496361d28c2a1a4649090d8108b0d04f52d8b32a1bc4009440c7f4b3c78ce8",
		"size": 21895,
	},
	"makeup": {
		"segments": [
			"AmazingFeature_makeup",
			"lua",
			"EffectFaceMakeupSystemScript.lua",
		],
		"sha256":
			"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		"size": 3297,
	},
	"clock": {
		"segments": ["AmazingFeature2999", "lua", "SeekModeScript.lua"],
		"sha256":
			"3dbaaea394b97db16b91990c06c648811ccded753f2aca69e76dd88020fc7cc0",
		"size": 6083,
	},
	"pupils": [
		{
			"segments": [
				"AmazingFeature_makeup",
				"mesh",
				"pupilFaceU_V2_blfh_1670245483.mesh",
			],
			"sha256":
				"a90b8d578a3dc3fcc72c388cdf75b9259960555a2a8355b2783e3ce9d7255fef",
			"size": 14834,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"mesh",
				"pupilCutoffFaceU_V2_omzn_1670245483.mesh",
			],
			"sha256":
				"ee4090f1e7eeecab0d923cf4f61f12eef582a93e764ce625274847a2d5931782",
			"size": 29484,
		},
	],
	"env": {
		"segments": ["AmazingFeature2999", "image", "051516.png"],
		"sha256":
			"32df4831cbcd58cc4d957af5950d97540ac41a84a123a36da95c18c849c588ee",
		"size": 28515,
		"width": 512,
		"height": 256,
	},
	"layers": [],
	"images": [
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"eye000_ankw_1670227485.png",
			],
			"sha256":
				"22bdf0fc79bf62d8acdb8261ae042e32f2c66c13f5904ed365e9eb4d7efeb36a",
			"size": 6006,
			"width": 800,
			"height": 800,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"blusher_rimc_1670233369.png",
			],
			"sha256":
				"2c37bc7aabdb133610ed04e3328811fa2dfd7d9d03be0c36d4f6e110cbb3c882",
			"size": 83830,
			"width": 512,
			"height": 512,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"facialfeatures000_iemg_1670227158.png",
			],
			"sha256":
				"42e47b84b84e327237bcb798467ebdbdfc89095917b0c47d22a3f1b57239034b",
			"size": 34179,
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_makeup", "image", "eye_mlgw_1670233334.png"],
			"sha256":
				"3579a728873b3240c010c1f2aff08645d7601372e5a6f2bcde64947e406f05fc",
			"size": 38143,
			"width": 500,
			"height": 256,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"eyelash_aozq_1670233324.png",
			],
			"sha256":
				"cdce69802b71df4594cdc6d8de0e48131c85f632c8358670ca5a8374c7cbc68d",
			"size": 7478,
			"width": 500,
			"height": 256,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"lips_idox_1670233436.png",
			],
			"sha256":
				"b6f3ee0c9573821f69264759898a1f08b3d300a72f9edf23abc708905b58c5df",
			"size": 62075,
			"width": 460,
			"height": 230,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"lipszz_xxxs_1670233429.png",
			],
			"sha256":
				"555dedd8e2892582c85fa87356438b27b37262dc926f6f5a65bff9c938d96069",
			"size": 60374,
			"width": 460,
			"height": 230,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"pupilBlend000000000_czuj_1670226812.png",
			],
			"sha256":
				"a2ad92288fd721670559ce7a423c8d992fc4a025a27ba9505e6b207bc135f0f7",
			"size": 18018,
			"width": 150,
			"height": 150,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"pupilCutoffFaceU_V2_zgrh_1670245483.png",
			],
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"size": 13347,
			"width": 450,
			"height": 230,
		},
	],
	"streams": [
		{
			"fps": 30,
			"hold": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_2",
					"prefix": "",
					"digits": 1,
					"startIndex": 2,
					"width": 512,
					"height": 512,
					"frames": 24,
					"size": 68872,
					"sha256":
						"76435ccab45d74f92c92cb5db63c9a529ee8a2b764c22779cd24226741a6cdfa",
				},
			],
		},
		{
			"fps": 30,
			"hold": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_3",
					"prefix": "",
					"digits": 1,
					"startIndex": 2,
					"width": 512,
					"height": 512,
					"frames": 24,
					"size": 283387,
					"sha256":
						"499ee2bcea2d9737c586c06be7d79a8490f659746da9ffc31228faad81df872c",
				},
			],
		},
		{
			"fps": 30,
			"hold": true,
			"paletteAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_4",
					"prefix": "",
					"digits": 1,
					"startIndex": 2,
					"width": 512,
					"height": 512,
					"frames": 24,
					"size": 92529,
					"sha256":
						"624c1240a622881a94fb80aeacd69e736e57491c990dce4bc135ebc47d495676",
				},
			],
		},
		{
			"fps": 24,
			"hold": true,
			"strips": [
				{
					"directory": "AmazingFeature_2d/seq/eyekira_2",
					"prefix": "eyekira_",
					"digits": 5,
					"startIndex": 0,
					"width": 800,
					"height": 800,
					"frames": 26,
					"size": 259154,
					"sha256":
						"ed18e1977f5763fbdf085450d40c269b6f9521c97b06b5a5241f689f83435fcd",
				},
			],
		},
		{
			"fps": 24,
			"hold": true,
			"strips": [
				{
					"directory": "eye_kira/seq/kira",
					"prefix": "kira_",
					"digits": 5,
					"startIndex": 0,
					"width": 800,
					"height": 942,
					"frames": 45,
					"size": 1546247,
					"sha256":
						"5eab97787304c7800854cf0118bc60cca077d840a2004625dafe4037d4e0dc46",
				},
			],
		},
	],
	"snow": [
		{
			"segments": ["AmazingFeature_2d", "main.scene"],
			"sha256":
				"300986aab3a0a143aae10dc951190c03c220085c09bc9e382a9fae2c21ebfc0c",
			"size": 4790,
		},
		{
			"segments": ["eye_kira", "main.scene"],
			"sha256":
				"40c587a1c70402392795095a305359c4fa596504b91987b7be3cc8375abcc844",
			"size": 5965,
		},
		{
			"segments": [
				"strongSharp_Chro",
				"Library",
				"ShaderData",
				"1b30559ba20a83ff65f33fdbc411399b",
				"shaderGLES",
				"173dd9be44e9c0fd66c1daa9c6fa6eae.frag",
			],
			"sha256":
				"1b59706170a6ffcd4f1812a880a9e9cc3fc15b3846ffb390d7f6d22f8d6ede86",
			"size": 6317,
		},
		{
			"segments": [
				"strongSharp_Chro",
				"Library",
				"ShaderData",
				"9adae6cb926640573df1722a4d002e20",
				"shaderGLES",
				"17dadc39cb63c7bdef0e986ad0c4130b.frag",
			],
			"sha256":
				"7fdb60d127b946f426a2a8a39fa3897d285fd55fc73caf18a8aec1f10007a849",
			"size": 557,
		},
	],
};
