import type { PresetControls } from "./animated-presets.js";
interface MaterialPin {
	file: string;
	size: number;
	sha256: string;
}
export interface MagnifierPreset extends PresetControls {
	family: "magnifier";
	kind: "circle" | "dashed" | "screenshot" | "heart" | "pointer" | "instant";
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
	secondarySlider: string;
	initial: Readonly<Record<string, number>>;
	sizeFactor: number;
	fragment: MaterialPin;
	kernel?: MaterialPin;
	kernelVertex?: MaterialPin;
	textures: readonly (MaterialPin & {
		name: string;
		width: number;
		height: number;
	})[];
}
export const MAGNIFIER_PRESETS: readonly MagnifierPreset[] = [
	{
		"family": "magnifier",
		"kind": "circle",
		"name": "放大镜",
		"effectId": "7399492805992729908",
		"resourceId": "7051836120224502308",
		"packageHash": "6dd8a07257d85f5ad496c2e056df47e6",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_color",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
		],
		"initial": {
			"scale": 2.0,
			"size": 0.30000001192092896,
			"line": 0.003000000026077032,
			"intensityout": 0.09140000492334366,
		},
		"sizeFactor": 0.6,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/0e1f3b8d1c83417f42c24839123516a5/shaderGLES/b83722bb219893bc596abc15a6e26662.frag",
			"size": 2078,
			"sha256":
				"12a912b2dfa9cdf8c46c71b9b0e4d2aa2c6899233bd85006f6d59d567692ed2e",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/yanse.png",
				"size": 1143,
				"sha256":
					"81213dcb90c8ebfdde921d046a63e09457fd2c8c3f1be82a07bf993751852223",
				"name": "insideImageTexture",
				"width": 720,
				"height": 1,
			},
		],
	},
	{
		"family": "magnifier",
		"kind": "dashed",
		"name": "圆形虚线放大镜",
		"effectId": "7399496411680640290",
		"resourceId": "7065242222068765198",
		"packageHash": "3d4c560d55a48e9afed25f7c45318875",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
		],
		"initial": {
			"scale": 1.5,
			"size": 0.23999999463558197,
			"line": 0.0031999999191612005,
			"intensityout": 0.0,
		},
		"sizeFactor": 0.3,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/fe80dca9591b9ee54b4a4d54d5e81ce8/shaderGLES/ae0923fdf16a279fc88bdd6defb793db.frag",
			"size": 2384,
			"sha256":
				"a1b37da0dc58d0d92686a4b3d84f824283bc5618b7e6aea3b3aedf7ae1a21544",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/yanse.png",
				"size": 3051,
				"sha256":
					"fbb3a24820c525ee53cd3f9914d27f652a89bc42c2fd98192fdd7331e03504c9",
				"name": "insideImageTexture",
				"width": 300,
				"height": 1,
			},
		],
		"kernel": {
			"file":
				"AmazingFeature/Library/ShaderData/03a3875fb1421d33fe8dc305988b04c9/shaderGLES/a78f14b69eca5ccc2117cc8f21ec3d14.frag",
			"size": 1069,
			"sha256":
				"03b734120189ccc20ebd12445f3bb4e209b469b1d4fc5c8ccbebf80ec06b5878",
		},
		"kernelVertex": {
			"file":
				"AmazingFeature/Library/ShaderData/03a3875fb1421d33fe8dc305988b04c9/shaderGLES/a78f14b69eca5ccc2117cc8f21ec3d14.vert",
			"size": 1288,
			"sha256":
				"66db4246f29518a4a527521b060f1d4927474b1d4df3dac42d04335d7e069661",
		},
	},
	{
		"family": "magnifier",
		"kind": "screenshot",
		"name": "拟截图放大镜",
		"effectId": "7399495600804334900",
		"resourceId": "7028458557058060831",
		"packageHash": "a6f98cb2bf81c40323f7f6e7f93e1735",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
		],
		"initial": {
			"intensityout": 0.0,
			"lineWidth": 0.0020000000949949026,
			"blackCircle": 0.001500000013038516,
			"scale": 1.5,
			"size": 0.36000001430511475,
			"myrect": 0.46399998664855957,
			"circle": 0.032999999821186066,
			"line": 0.0031999999191612005,
		},
		"sizeFactor": 0.6,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/37864b1c597660ab0092e5f0042cfa3d/shaderGLES/81e00a3501551f61f404c1414d8459fb.frag",
			"size": 3866,
			"sha256":
				"ec0e0a9cd3ec35fd64379708501bf8295b0197f88a4c1b9437a0b18a4c44520f",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/border.png",
				"size": 10447,
				"sha256":
					"994ab78eb7f36a989098c3d7690368a813417d57aaf1c4a74c4ecdbb73a32aa0",
				"name": "shapeTexture",
				"width": 736,
				"height": 738,
			},
			{
				"file": "AmazingFeature/image/mask.png",
				"size": 3687,
				"sha256":
					"69756cc1633fd7af03c6027268652846442b201cca40f5d8274ac80e4a14ab96",
				"name": "maskTexture",
				"width": 736,
				"height": 738,
			},
		],
		"kernel": {
			"file":
				"AmazingFeature/Library/ShaderData/c3109696ba22cf7546c00e7b5d54b92c/shaderGLES/550bcdc5363fce4d0c554893466bf7e3.frag",
			"size": 1069,
			"sha256":
				"03b734120189ccc20ebd12445f3bb4e209b469b1d4fc5c8ccbebf80ec06b5878",
		},
		"kernelVertex": {
			"file":
				"AmazingFeature/Library/ShaderData/c3109696ba22cf7546c00e7b5d54b92c/shaderGLES/550bcdc5363fce4d0c554893466bf7e3.vert",
			"size": 1288,
			"sha256":
				"66db4246f29518a4a527521b060f1d4927474b1d4df3dac42d04335d7e069661",
		},
	},
	{
		"family": "magnifier",
		"kind": "heart",
		"name": "爱心边框",
		"effectId": "7399494382342196515",
		"resourceId": "7065927898833621511",
		"packageHash": "fdff180508fbfc95cf26966b4ba9a4ca",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
		],
		"initial": {
			"scale": 1.5,
			"size": 0.3499999940395355,
			"line": 0.0031999999191612005,
			"intensityout": 0.5,
		},
		"sizeFactor": 0.7,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/1d2aaea1ab73cc60f9308dc7f6e21d32/shaderGLES/9e664f7033240aa310239ccca7ff5b46.frag",
			"size": 3080,
			"sha256":
				"a7d9aa66f3e25389da3123a80aeada2c8dcb5fb00e3bb2410d2c5ecc01eb6dab",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/yanse.png",
				"size": 451,
				"sha256":
					"cc0d529eec3353bdbdd041864141c6baebed9cdd4ba291ae52ba72fdfdef3037",
				"name": "insideImageTexture",
				"width": 300,
				"height": 1,
			},
			{
				"file": "AmazingFeature/image/border.png",
				"size": 122823,
				"sha256":
					"2f0a04889bb80389c9366bab6624c05c17279ed9767d302dc24d0c9651a3b1d9",
				"name": "shapeTexture",
				"width": 896,
				"height": 836,
			},
			{
				"file": "AmazingFeature/image/mask.png",
				"size": 137186,
				"sha256":
					"53ea4d30280da804ecba3fadc5c4d5b95047f57a08f5f41828058ce603f14be1",
				"name": "maskTexture",
				"width": 896,
				"height": 836,
			},
		],
		"kernel": {
			"file":
				"AmazingFeature/Library/ShaderData/5e745163a4bede6b6603ac9fc740ec2e/shaderGLES/17bfca03a1912ef8b03a3898cb195359.frag",
			"size": 1069,
			"sha256":
				"03b734120189ccc20ebd12445f3bb4e209b469b1d4fc5c8ccbebf80ec06b5878",
		},
		"kernelVertex": {
			"file":
				"AmazingFeature/Library/ShaderData/5e745163a4bede6b6603ac9fc740ec2e/shaderGLES/17bfca03a1912ef8b03a3898cb195359.vert",
			"size": 1288,
			"sha256":
				"66db4246f29518a4a527521b060f1d4927474b1d4df3dac42d04335d7e069661",
		},
	},
	{
		"family": "magnifier",
		"kind": "pointer",
		"name": "箭头放大镜",
		"effectId": "7399493666965949730",
		"resourceId": "7067461440960991752",
		"packageHash": "1acef8c5ac8f57aa2cb097965dd40cba",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.75,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
		],
		"initial": {
			"intensityout": 0.0,
			"angle": -120.0,
			"scale": 1.5,
			"angleSize": 1.100000023841858,
			"line": 0.6000000238418579,
			"size": 0.5,
		},
		"sizeFactor": 1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/a87ee8ed395057b734898cb64299be56/shaderGLES/35937ec9768e9c5ca2e4cd02f2539d5e.frag",
			"size": 8410,
			"sha256":
				"e84f51ce85b90bf3c77b44b1009aa02eb6600988e1dffdc11198315d94bed4a6",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/yanse.png",
				"size": 12061,
				"sha256":
					"91d5badbd427e522e2e446a4485fda4007e3887e182b2f39dc3f2df05a861ce3",
				"name": "insideImageTexture",
				"width": 300,
				"height": 1,
			},
		],
		"kernel": {
			"file":
				"AmazingFeature/Library/ShaderData/a8e6d394149d0b046980559c384d0278/shaderGLES/8484f3b0b3a22740965f59558706fc65.frag",
			"size": 1069,
			"sha256":
				"03b734120189ccc20ebd12445f3bb4e209b469b1d4fc5c8ccbebf80ec06b5878",
		},
		"kernelVertex": {
			"file":
				"AmazingFeature/Library/ShaderData/a8e6d394149d0b046980559c384d0278/shaderGLES/8484f3b0b3a22740965f59558706fc65.vert",
			"size": 1288,
			"sha256":
				"66db4246f29518a4a527521b060f1d4927474b1d4df3dac42d04335d7e069661",
		},
	},
	{
		"family": "magnifier",
		"kind": "instant",
		"name": "ins风放大镜",
		"effectId": "7399496774555045120",
		"resourceId": "6992465511455920676",
		"packageHash": "356ae8e04b13753fba579bab17a60d5b",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
		],
		"initial": {
			"myD": 0.04600000008940697,
			"intensityout": 0.0,
			"scale": 1.5,
			"lineWidth": 0.0010000000474974513,
			"myrect": 0.45399999618530273,
			"line": 0.0031999999191612005,
			"size": 0.3499999940395355,
		},
		"sizeFactor": 0.7,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/97926df8719dcd3a822512a104e8a713/shaderGLES/b82a9981c96e91a5945aa050dd61ff98.frag",
			"size": 3575,
			"sha256":
				"3373c5e4a4ac72801f187df786035fa4076af1094e3604f33574eefeab43047f",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/border.png",
				"size": 14499,
				"sha256":
					"d60478c2b8b433326e926fe15f66efa7df63bd7708b750382150847dd7d2ccc7",
				"name": "shapeTexture",
				"width": 599,
				"height": 750,
			},
			{
				"file": "AmazingFeature/image/mask.png",
				"size": 3503,
				"sha256":
					"f619324df1641a3cafd0366904b7e295b8fbb6b5a0bbc09fdd6519152b8461ce",
				"name": "maskTexture",
				"width": 599,
				"height": 750,
			},
		],
		"kernel": {
			"file":
				"AmazingFeature/Library/ShaderData/9aa57d61718fa1ee39baff9aef626ed5/shaderGLES/00427fc6692c73a420599e566c006c18.frag",
			"size": 1069,
			"sha256":
				"03b734120189ccc20ebd12445f3bb4e209b469b1d4fc5c8ccbebf80ec06b5878",
		},
		"kernelVertex": {
			"file":
				"AmazingFeature/Library/ShaderData/9aa57d61718fa1ee39baff9aef626ed5/shaderGLES/00427fc6692c73a420599e566c006c18.vert",
			"size": 1288,
			"sha256":
				"66db4246f29518a4a527521b060f1d4927474b1d4df3dac42d04335d7e069661",
		},
	},
];
