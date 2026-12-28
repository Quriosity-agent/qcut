import type { DenseProfile } from "./face-dense.js";
export const DENSE_FACES: readonly DenseProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-dense",
		"effectId": "7399499040922045711",
		"name": "轮廓扫描",
		"resourceId": "7260773990178755129",
		"packageHash": "f73ba06cd32bb3354adf6008cb986515",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0.6000000238418579,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_soft",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
		],
		"layout": "scan",
		"streams": [],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 18579,
			"sha256":
				"5e00f77b8723fc03226f1a57e7d1859026a3e5ad323f72fa7856647308ff44b5",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "face3d.mesh"],
			"size": 80510,
			"sha256":
				"e096a1aa6819bc37ba78a716387ecf49d250cd499ce2699bd68008cead4aa449",
		},
		"eyes": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 23871,
			"sha256":
				"aab1a28b37567ffc6f075e5b8ac2b41d79e93c6a3c7a9cc2979e7da5c2eb4aa6",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 322,
				"sha256":
					"46afe6179638b8f709b276ec9f6ffabb2f6f028c2677ae2d1fb33180e2b5a28e",
				"width": 180,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "c1.png"],
				"size": 41934,
				"sha256":
					"8abe592ebbe2c7fa4f6bab3b77cdcbdfa89566a7e7a2c9b1d09ffa50827d6edd",
				"width": 900,
				"height": 460,
			},
		],
		"shaders": {
			"scan.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b4232362cbb2e8ddc19771fa7629501e",
					"shaderGLES",
					"5eaa087bd5b3201395be10f94a2e9653.frag",
				],
				"size": 1620,
				"sha256":
					"23b781f8770e5272c24a0adad262b758f68a47135daad1a24f6f1a689d9a2a25",
			},
			"scan.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b4232362cbb2e8ddc19771fa7629501e",
					"shaderGLES",
					"5eaa087bd5b3201395be10f94a2e9653.vert",
				],
				"size": 682,
				"sha256":
					"7c85a852b15f3817f569a99d7c56ebe1a7ad93ecdcecf681817dd192fa0ec05f",
			},
			"erode.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e793b9a7c6eacd58ff41b9c7771b1e13",
					"shaderGLES",
					"a64d2ae53a212f929caf630547422207.frag",
				],
				"size": 360,
				"sha256":
					"e36aef449585f446efdc5fb67ee18b61ffe75d5034f688d08cfc1cbcfd088c19",
			},
			"erode.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e793b9a7c6eacd58ff41b9c7771b1e13",
					"shaderGLES",
					"a64d2ae53a212f929caf630547422207.vert",
				],
				"size": 719,
				"sha256":
					"7aa957dcf874ae17d69b33832f899a673b07aba551b3890dc23a817eb5840903",
			},
			"RBlur.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"96585e6a16eeefb5689c8369065cfecd",
					"shaderGLES",
					"afd25eb22854943b7226f58e4dec949f.frag",
				],
				"size": 768,
				"sha256":
					"0a977debcbe42b185c7def951587754a9b339842526ec741f5879d19f6538c4c",
			},
			"RBlur.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"96585e6a16eeefb5689c8369065cfecd",
					"shaderGLES",
					"afd25eb22854943b7226f58e4dec949f.vert",
				],
				"size": 215,
				"sha256":
					"3a641f97a962627a1a9a3a8d526a46ae2072eb7b371e9b74dd899654bad2be10",
			},
			"fBlend.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"45c9909b687ddcc6173cf8fb3d7fc2fb",
					"shaderGLES",
					"8beb3d8a88559d5b39568b12f72fb7cf.frag",
				],
				"size": 2111,
				"sha256":
					"556f6a47c51f15ab24c3e0e7733bd8e0196f1565d2667680cf7da6d8fcf4ff11",
			},
			"fBlend.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"45c9909b687ddcc6173cf8fb3d7fc2fb",
					"shaderGLES",
					"8beb3d8a88559d5b39568b12f72fb7cf.vert",
				],
				"size": 215,
				"sha256":
					"3a641f97a962627a1a9a3a8d526a46ae2072eb7b371e9b74dd899654bad2be10",
			},
			"gauss2.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b29c78424092a699a3c1eaf9656a3d9c",
					"shaderGLES",
					"3cd29b137332c63ec86aa4c4ae9a5042.frag",
				],
				"size": 507,
				"sha256":
					"a90d6454fbe6e70411faeeb2ab53dbdf7ce713460c0ed47d5e5fc7a1fb435ab4",
			},
			"gauss2.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b29c78424092a699a3c1eaf9656a3d9c",
					"shaderGLES",
					"3cd29b137332c63ec86aa4c4ae9a5042.vert",
				],
				"size": 539,
				"sha256":
					"7ec8e3f2ea78d72719f3d7e81366e1eb8888de5aaf2c608fde7334bae10dd071",
			},
			"eye_part_faceu2991_xshader_xshader.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1ea72b8ff9fbf4bf5d735550503aab6a",
					"shaderGLES",
					"887dac905b7864b9c12b12ad3b338171.frag",
				],
				"size": 1086,
				"sha256":
					"468754c0eb60e090680eecd693eb9c2242db6c510634bf4efd694a5b8b6b1268",
			},
		},
	},
	{
		"family": "face-prop",
		"kind": "face-dense",
		"effectId": "7399498685928721664",
		"name": "脸部故障",
		"resourceId": "7260774105073324602",
		"packageHash": "5c24c94cc0557d8169c405adc0ec86d3",
		"category": "34205",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_background_animation",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.6000000238418579,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
		],
		"layout": "glitch",
		"streams": [],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 28998,
			"sha256":
				"ffeae54f4237de8169b2c92b89633cdab58c50fc22e11f3e5c2a492d504dd2ef",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "face3d.mesh"],
			"size": 77462,
			"sha256":
				"54a49f988457d1aac177ff286c83102d2e24cc97a7a6ee98e07221936b1ddb8e",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 322,
				"sha256":
					"46afe6179638b8f709b276ec9f6ffabb2f6f028c2677ae2d1fb33180e2b5a28e",
				"width": 180,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "mianju_gray_layer1024.png"],
				"size": 361827,
				"sha256":
					"7fd9e7847685832ec4180e1ca9aea133b6776fc2f36e4883e544f4019f4d2f21",
				"width": 1024,
				"height": 1024,
			},
			{
				"segments": ["AmazingFeature", "image", "mianju_gray_layer512.png"],
				"size": 92093,
				"sha256":
					"5ecdd1fe753f8adfda710b902700ebcb3cd7cb92c1033c4698277af0bc580a4a",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "mianju_gray_layer64.png"],
				"size": 11291,
				"sha256":
					"3eb3ca15f9e1c9cbe9de0f823c890db7115e8fd22177b987353f9d2c1d92a041",
				"width": 64,
				"height": 64,
			},
		],
		"shaders": {
			"maskGuass.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"daddf5306fb6029bd6ac078356eeb690",
					"shaderGLES",
					"ae04637b7a5690b98650a5093b1e73cf.frag",
				],
				"size": 484,
				"sha256":
					"89c64d72c0e7e4b8aaaaa4e199654686de1afa6a53a917da3a683837fce03f57",
			},
			"maskGuass.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"daddf5306fb6029bd6ac078356eeb690",
					"shaderGLES",
					"ae04637b7a5690b98650a5093b1e73cf.vert",
				],
				"size": 635,
				"sha256":
					"82f65f722f80338e4ca290bf01f9615c49249f90fe5690b95bce304863d1d0ea",
			},
			"resize4down.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bf9e8374afd2571cf9226b0292395be0",
					"shaderGLES",
					"4340d40f435d3807b90d90df37fb2c7d.frag",
				],
				"size": 284,
				"sha256":
					"da916b60452c04ede062ba5233d8de42978a31c4275b4a4cc759ba0e04d8b48f",
			},
			"resize4down.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bf9e8374afd2571cf9226b0292395be0",
					"shaderGLES",
					"4340d40f435d3807b90d90df37fb2c7d.vert",
				],
				"size": 175,
				"sha256":
					"2dc35723ea121da5c6f8958eaf340480159c5262d91594fb4cbe062ec181149f",
			},
			"upscale.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"325cb622b604d14c439e6f608c042819",
					"shaderGLES",
					"f73b1a9cf27dfe05604c88e09353bfc9.frag",
				],
				"size": 220,
				"sha256":
					"4c66cff5cb6395d040d74e4d63317a4afd577d11026a298468ce6a486238db95",
			},
			"upscale.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"325cb622b604d14c439e6f608c042819",
					"shaderGLES",
					"f73b1a9cf27dfe05604c88e09353bfc9.vert",
				],
				"size": 175,
				"sha256":
					"2dc35723ea121da5c6f8958eaf340480159c5262d91594fb4cbe062ec181149f",
			},
			"finalRender.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f02611ba5796ee73235ef8b5c6a37fd",
					"shaderGLES",
					"914791c1e9200315a13ca923ebfb5074.frag",
				],
				"size": 11246,
				"sha256":
					"7f78e4c5f07505084ab7e094da980c0dcb8f2834036cc137e9b637a7e960885a",
			},
			"finalRender.vert": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f02611ba5796ee73235ef8b5c6a37fd",
					"shaderGLES",
					"914791c1e9200315a13ca923ebfb5074.vert",
				],
				"size": 185,
				"sha256":
					"af402f1656cbb7e840893e85bef46987e23887c40dd4891e0440a39943114ebc",
			},
			"eye3DMask.frag": {
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1eefc12ef2d7c469bf66040cd6aa9813",
					"shaderGLES",
					"6cd681573d62558e91f76741eea8a427.frag",
				],
				"size": 702,
				"sha256":
					"de40fd648f90e673b0971b69bdd7786f50cb4bcdeec7b64ca127260f0a3ae2fb",
			},
		},
	},
];
