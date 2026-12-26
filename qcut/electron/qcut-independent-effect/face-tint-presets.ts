import type { TintProfile } from "./face-tint.js";
export const TINT_PROFILES: readonly TintProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-tint",
		"streams": [],
		"effectId": "7395461444482960675",
		"name": "脸绿了",
		"resourceId": "7023661644853023263",
		"packageHash": "1329c2aea531762aefc94a07d940fec8",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.500499963760376,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.8016999959945679,
		"layout": "green",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2279,
			"sha256":
				"68d373f687e7c5f3f2fe3569f22954dad152a9255cb0b98d76d7d707b617de01",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"686de3f0898506cb6b7762f2e42b385a22658dff3f0aca7202f9c4abb73bb2dc",
		},
		"mask": {
			"segments": ["AmazingFeature", "image", "BlackFace.png"],
			"size": 8810,
			"sha256":
				"3b9984634b7ae55fce01471a726c4f349d19f87d880215079919075c33a905af",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2e895bb41a574fa9b4492fc3c55ac7b6",
					"shaderGLES",
					"5e0203059378a1aeac0ce48ffbef73e8.frag",
				],
				"size": 1868,
				"sha256":
					"352a1493942ba0709b8eb4700720d76e9459809247d5cc127253ef47d7cf21df",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"34ed890561df4c3bdd9cece80f00706c",
					"shaderGLES",
					"567573a97ba4dd7852955cfb30a7d78e.frag",
				],
				"size": 1837,
				"sha256":
					"e35524cb359fb02dd08561a5f65c3b8e11402b3bc1fa8a1d0291cdf2b29281c2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d6d3b70a87d6b93d474a95ddc8b4b16b",
					"shaderGLES",
					"bedd2496a525534c685d40cbd1ecc740.frag",
				],
				"size": 432,
				"sha256":
					"e66f2ce383786a122d98de76bf6f86d1207f77999a880835618f627ee5c36f26",
			},
		],
	},
];
