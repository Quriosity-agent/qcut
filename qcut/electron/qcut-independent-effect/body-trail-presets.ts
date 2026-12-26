function trailAsset({
	path,
	size,
	sha256,
}: {
	path: string;
	size: number;
	sha256: string;
}) {
	return { segments: path.split("/"), size, sha256 };
}
const legacyStripAsset = {
	size: 6043,
	sha256: "0ebb7041f940e9546f6a59b4072e6946cc89cb88271bf4400bfa46f3bc3a87cf",
} as const;
const ribbonAsset = {
	size: 1946,
	sha256: "29445e74137e3f7b34c9a0222a943c4b7e1847275c9740d6ff07a979eb6d697e",
} as const;
const spriteAsset = {
	size: 1625,
	sha256: "478bbdec096bc11dd6c552a9e3461f5abd8a2eb17ac07321dcd0d80cb1da7cce",
} as const;
const screenBlurAsset = {
	size: 1424,
	sha256: "1eb4665c30379c6dee05fb069d2dcd1b0aafcea139d1ecac089e03085ebfb967",
} as const;
const skeletonAsset = {
	size: 14004,
	sha256: "b9c733683a12348164978b0f021630667a00da6f61760e8e40307ff0a14ff398",
} as const;
const residueAsset = {
	size: 381,
	sha256: "2e10d7e7687df8a64ff867ffbcb13a4df0afaeb4f48a8422a3168d26b5fe79f7",
} as const;
const noteAtlasAsset = {
	size: 63964,
	sha256: "7e1dadb01e6e53021a67b8ceea21d14890729225169507f27fc6a66d5c7749c3",
} as const;
const timedControllerAsset = {
	size: 5515,
	sha256: "7aeb9a96adef8fcbd602e726e65eb13468788cfe841be1f0a571fa0b388d4a35",
} as const;
const stripAsset = {
	size: 6097,
	sha256: "14b5012c4ac3c4cdfbe1f4f3d7ff30f4c21a91f77b9200817d216e6d706cc50b",
} as const;
const bloomAsset = {
	size: 4477,
	sha256: "09b7db825e6fab728657c279f2a6282a172cd10b58dc56e057c3f2f68ec010ea",
} as const;
const timedOverlayAsset = {
	size: 2014,
	sha256: "aa148c92a486c50e950cf7fcf20cdf9d4af13a656be2445bdd46b732532843f6",
} as const;
const symbolAtlasAsset = {
	size: 43765,
	sha256: "1a4b553345e1dfda0d693ded804f3766a7c11e52bd6961830f0309b2b10dcea0",
} as const;
const defaults = {
	family: "portrait-effect",
	kind: "body-trail",
	category: "34206",
	vip: false,
	defaultDurationMs: 3000,
	requiresMatte: false,
	slider: "",
	defaultValue: 0,
	timed: false,
	rollingRight: true,
	power: 2.5,
	gain: 1,
	bloom: 3,
	gamma: 1.3,
	outerPower: 0.6,
} as const;
export const BODY_TRAILS = [
	{
		...defaults,
		"effectId": "7399498759706627363",
		"name": "火焰拖尾",
		"resourceId": "7008060347789611551",
		"packageHash": "b1156998ddfcc324fc1081299b833774",
		"sheet": "fire",
		"origin": [0.2145994008, 0.1889566034, -0.1506028026, 0.02225608006],
		"tail": [1.0, 0.0, 0.0, 1.0],
		"head": [0.363335103, 0.363331407, 0.363331407, 1.0],
		"inner": [1.0, 0.915750682, 0.0, 1.0],
		"outer": [1.0, 0.0, 6.00814783e-5, 1.0],
		timeline: trailAsset({
			"path": "cleanAvatar3D/lua/anim/SeekModeScript.lua",
			"size": 8063,
			"sha256":
				"455195a518b9dd4cac8bdb18c0fdd111000ec68da741b5146e56e27d7c44b675",
		}),
		script: trailAsset({
			"path": "cleanAvatar3D/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
			"size": 14051,
			"sha256":
				"6c3602c05072c8ccc14e4f16c7c1beae5e3af36a0d5912c363a3116e4fd4460c",
		}),
		controller: trailAsset({
			...legacyStripAsset,
			path: "cleanAvatar3D/pass/skeletonTrail/lua/TrailRenderer.lua",
		}),
		shaders: [
			trailAsset({
				...ribbonAsset,
				path: "cleanAvatar3D/Library/ShaderData/e92a9cc588050aa7ddfe511d373e84d6/shaderGLES/0d3ba5a5c1b0220810cbccf0452e24f2.frag",
			}),
			trailAsset({
				...spriteAsset,
				path: "cleanAvatar3D/Library/ShaderData/97d27a41de60567c319c3ad02f601a02/shaderGLES/e4c966db0670ce9db3a93d194a29b987.frag",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/96063dea3d6e8137856dec651393149e/shaderGLES/c28a2aa7e37282d554b3fb8ba7e0e3e2.frag",
				"size": 422,
				"sha256":
					"e155e47c493ff56abb43d5aba3ca1e37ceb4005cda2dbefb6d7d27399b2e9271",
			}),
			trailAsset({
				...screenBlurAsset,
				path: "cleanAvatar3D/Library/ShaderData/aba35962a7366bdba5b0cdc3d204aa46/shaderGLES/a91299d601aff5161eed4a82406ccddc.frag",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/eab65368fc080fc83deae194d2ef5a87/shaderGLES/c35accd3b777cd840922437062dc76b9.frag",
				"size": 4524,
				"sha256":
					"3fe66884a7ac3cd8a72c29b5b78630fc723a82ba6815bde731d8d1c9a876a6a3",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/82ea447f54f8ce088869dbd511344038/shaderGLES/253f4ace6f283d0263312629fb83b24b.frag",
				"size": 703,
				"sha256":
					"2dc8dc6563cf91e8da7feca92b48fa8460b4fa5c985eee59d6045748b530db0b",
			}),
		],
		images: [],
	},
	{
		...defaults,
		"effectId": "7399498802278714676",
		"name": "星星拖尾",
		"resourceId": "7007679689388986888",
		"packageHash": "4641447b3eb4dca707f81259a1697181",
		"sheet": "stars",
		"origin": [0.1702913046, 0.03383043036, -0.2654843926, -0.07020892948],
		"tail": [0.347719997, 0.934589207, 0.75554961, 1.0],
		"head": [0.160784304, 0.160784304, 0.160784304, 1.0],
		"gain": 1.5,
		"inner": [0.144525602, 0.431484193, 0.568288922, 1.0],
		"outer": [0.0970467627, 0.611680627, 0.733996212, 1.0],
		timeline: trailAsset({
			"path": "cleanAvatar3D/lua/anim/SeekModeScript.lua",
			"size": 6484,
			"sha256":
				"cc222ecd444e7701ebde11220788dd927a24299cbb1470979665eae7329bb3b5",
		}),
		script: trailAsset({
			...skeletonAsset,
			path: "cleanAvatar3D/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
		}),
		controller: trailAsset({
			...legacyStripAsset,
			path: "cleanAvatar3D/pass/skeletonTrail/lua/TrailRenderer.lua",
		}),
		shaders: [
			trailAsset({
				...ribbonAsset,
				path: "cleanAvatar3D/Library/ShaderData/a3f13333f71042289e172b68c40b5d13/shaderGLES/92e24d0f0c36bbf1ae7f88250c0c21e6.frag",
			}),
			trailAsset({
				...spriteAsset,
				path: "cleanAvatar3D/Library/ShaderData/4e8aff889326820af4cdafd5f17c58e2/shaderGLES/488451c2fb1e34a1b461f9317a69fef5.frag",
			}),
			trailAsset({
				...residueAsset,
				path: "cleanAvatar3D/Library/ShaderData/3069233f8f935ddc6f7038fa17e39941/shaderGLES/be6959386926a9b38571d17c1927e231.frag",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/40d3a3e7107298b888405f94686f546d/shaderGLES/4cf1f6902e7de910faa9eb44343ebc35.frag",
				"size": 1449,
				"sha256":
					"f9b50f0edf9fe7cbb707da689b92532436c5efcc8973d7e762ed5a567a45b911",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/3e991d663be41bf45ed7685d8a8c62d3/shaderGLES/d271b8975bf0134f673097dd89a15d4a.frag",
				"size": 3956,
				"sha256":
					"4eb321818b78351d1c94c2af6cb46ec4ad540f061f762a75fa261b3759bbb7f4",
			}),
			trailAsset({
				"path":
					"cleanAvatar3D/Library/ShaderData/12c824d20fe0025a7d8ece97433a323e/shaderGLES/74d337d4234a08689bf3f3fe6186a519.frag",
				"size": 962,
				"sha256":
					"b4aa1ec79ba30565a85436940e5e33566a2b03c5c73f20171a6aa902e7b7331c",
			}),
		],
		images: [
			{
				...trailAsset({
					"path": "cleanAvatar3D/image/tianshi.png",
					"size": 16645,
					"sha256":
						"f1db77691336da5db78ab1485e9fb9915661673157db6b3ec9a57fa43fcfca51",
				}),
				width: 250,
				height: 160,
			},
		],
	},
	{
		...defaults,
		"effectId": "7399498208507923752",
		"name": "音符拖尾",
		"resourceId": "7008458769675850248",
		"packageHash": "d29a657dac99a8b614f69e01e99c7681",
		"sheet": "notes",
		"origin": [-0.04836080968, 0.06333167851, -0.08896256238, 0.546806097],
		"tail": [0.0803264976, 0.0924719125, 0.607535422, 1.0],
		"head": [0.162740394, 0.162741005, 0.162742004, 1.0],
		"gain": 1.5,
		"gamma": 1.0,
		"inner": [0.188906401, 1.0, 0.964771807, 1.0],
		"outer": [0.188906401, 1.0, 0.964771807, 1.0],
		timeline: trailAsset({
			"path": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 33803,
			"sha256":
				"b980abe94e46ede07cb77b2c47f4e2341bb505f95303199c11a4986abfe33774",
		}),
		script: trailAsset({
			"path": "AmazingFeature/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
			"size": 9787,
			"sha256":
				"634e5daf8b9287913b15d7f50279e6027732756688a4f90036f0fa82f602b701",
		}),
		controller: trailAsset({
			"path": "AmazingFeature/pass/skeletonTrail/lua/TrailRenderer.lua",
			"size": 6051,
			"sha256":
				"58c519ba08dee53bd21f147b1788fb7261d97346fdd27a19e0be75854a8a8bbf",
		}),
		shaders: [
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/2438c17c93154337236a498f39226074/shaderGLES/55dbfbda6f25788ecdf13d6a4a8deb72.frag",
				"size": 1918,
				"sha256":
					"87692fb9c923d48267774b484830fd5dad2fda0b669eb55660cf5cdcb676134a",
			}),
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/ada49868c9e5bbff6eda8698fc2b66ce/shaderGLES/a32477a88ed691dee177bbeed5bb917d.frag",
				"size": 1611,
				"sha256":
					"7695267a8e4c6baea0c88a3c14e5107c8e65c5998c74947fc3c56b42a526dc89",
			}),
			trailAsset({
				...residueAsset,
				path: "AmazingFeature/Library/ShaderData/ae8e5bc0d95deb9c328fa3ccdcfef68b/shaderGLES/fb531054ec078a830b8d1856132702f5.frag",
			}),
			trailAsset({
				...screenBlurAsset,
				path: "AmazingFeature/Library/ShaderData/6535f81c3dfee412d718d709d0651286/shaderGLES/64e637144061adcfee91aa48e30199f6.frag",
			}),
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/7f870c2814bc8086e5d5b74161fd50bc/shaderGLES/19777e58a6b9ed658ac326589f58fb9a.frag",
				"size": 4528,
				"sha256":
					"4bf2274fc133ddee6acc11c9dfd317b4d1dc91dd9b076c9220587f78dde5ecac",
			}),
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/1f078310462225ba4656b9df78075d52/shaderGLES/c00252c6353f08e7c3762c90309d669e.frag",
				"size": 3138,
				"sha256":
					"4ea3590e6ee8398f3f772ec911e7a5ce85280ac312dd9ef38ae0a7dde1270abc",
			}),
		],
		images: [
			{
				...trailAsset({
					...noteAtlasAsset,
					path: "AmazingFeature/image/music.png",
				}),
				width: 1008,
				height: 160,
			},
		],
	},
	{
		...defaults,
		"effectId": "7399498942783786292",
		"name": "几何拖尾 I",
		"resourceId": "6985081270208303653",
		"packageHash": "7b2e5845f1bf1c2cc1b44c2696de67b5",
		"sheet": "symbols",
		"timed": true,
		"origin": [0.4931573868, -0.0631268993, -0.04063415155, 0.1077983007],
		"tail": [0.125490203, 0.227450997, 0.905882418, 1.0],
		"head": [0.180392206, 0.180392206, 0.180392206, 1.0],
		"inner": [0.776470602, 0.211764693, 0.929411829, 1.0],
		"outer": [0.819607913, 0.121568598, 0.952941179, 1.0],
		timeline: trailAsset({
			...timedControllerAsset,
			path: "AmazingFeature/lua/SeekModeScript.lua",
		}),
		script: trailAsset({
			"path": "AmazingFeature/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
			"size": 14005,
			"sha256":
				"09e3c0ad146a85c2eb5408ae0e4f1389ee7bf099fe97d6b31242d82083aea8bb",
		}),
		controller: trailAsset({
			...stripAsset,
			path: "AmazingFeature/pass/skeletonTrail/lua/TrailRenderer.lua",
		}),
		shaders: [
			trailAsset({
				...ribbonAsset,
				path: "AmazingFeature/Library/ShaderData/a5bcca567df6927775f256108b646ff6/shaderGLES/aea63827a4fb692df30ba8d61ece4e71.frag",
			}),
			trailAsset({
				...spriteAsset,
				path: "AmazingFeature/Library/ShaderData/08de3a48ebe880918aebb2ec605b1b6d/shaderGLES/d757b43d4c95cb2291f41d6f88fd75e1.frag",
			}),
			trailAsset({
				...residueAsset,
				path: "AmazingFeature/Library/ShaderData/a9c257b34d72d054c1cc95809cfad797/shaderGLES/293d7ca4fe7db7840f6166aeaa1cdeae.frag",
			}),
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/04b56e165764f7240e961f54049748af/shaderGLES/d929a974fc128beddad8bd1f5c62e71a.frag",
				"size": 1448,
				"sha256":
					"10beaa7420f14f7d59ed27884f82c7595bb9bcc66d38d141bfcb60aaca1dd602",
			}),
			trailAsset({
				...bloomAsset,
				path: "AmazingFeature/Library/ShaderData/4342604870c2d6ee3b297d8a8a49af6c/shaderGLES/ab23c10ae5eb7f5096263abafa9aded7.frag",
			}),
			trailAsset({
				...timedOverlayAsset,
				path: "AmazingFeature/Library/ShaderData/a2a4338e0165001bb643ccc399690bea/shaderGLES/87473936e354d3c238dc41f0d6438921.frag",
			}),
		],
		images: [
			{
				...trailAsset({
					...symbolAtlasAsset,
					path: "AmazingFeature/pass/skeletonTrail/image/saibo.png",
				}),
				width: 1134,
				height: 160,
			},
		],
	},
	{
		...defaults,
		"effectId": "7399497589105642752",
		"name": "音符拖尾 II",
		"resourceId": "7002176395312894494",
		"packageHash": "097d27eab3b8c3c7c6477ca81cd07933",
		"sheet": "symbols",
		"timed": true,
		"rollingRight": false,
		"origin": [0.1471676975, -0.06113760918, -0.1441878974, 0.1354973018],
		"tail": [0.550845981, 0.254886687, 0.135285407, 1.0],
		"head": [0.309803903, 0.309803903, 0.309803903, 1.0],
		"inner": [0.925867796, 0.166827396, 0.669677079, 1.0],
		"outer": [0.938949883, 0.1978461, 0.197890595, 1.0],
		timeline: trailAsset({
			...timedControllerAsset,
			path: "AmazingFeature/lua/SeekModeScript.lua",
		}),
		script: trailAsset({
			"path": "AmazingFeature/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
			"size": 13977,
			"sha256":
				"9a23456cb45631af8cce0d98bfacad9e480e08fab4cdbf4325d41171f8244123",
		}),
		controller: trailAsset({
			...stripAsset,
			path: "AmazingFeature/pass/skeletonTrail/lua/TrailRenderer.lua",
		}),
		shaders: [
			trailAsset({
				...ribbonAsset,
				path: "AmazingFeature/Library/ShaderData/aea24e2d63f5a01a9fcf7be0c3405226/shaderGLES/3a6e2dc8e00222456f0b6daf4a1db404.frag",
			}),
			trailAsset({
				...spriteAsset,
				path: "AmazingFeature/Library/ShaderData/95c3dd206b35f64fb9102847d8217216/shaderGLES/2f57ede4004cdf6c5eb78f3c5484bada.frag",
			}),
			trailAsset({
				...residueAsset,
				path: "AmazingFeature/Library/ShaderData/77104b3339e802b2f8748ba6b96f6ef7/shaderGLES/021d3bedb0dd60e86913a6771a3484b6.frag",
			}),
			trailAsset({
				...screenBlurAsset,
				path: "AmazingFeature/Library/ShaderData/62c674a75140116ed5e267865bb99e20/shaderGLES/9ac60e18134b2023b6123ca0d8059a6f.frag",
			}),
			trailAsset({
				...bloomAsset,
				path: "AmazingFeature/Library/ShaderData/dc24541251c36f9978ac1407f5760451/shaderGLES/5b78dd82262fb30a978c36e1d7b5c8ff.frag",
			}),
			trailAsset({
				...timedOverlayAsset,
				path: "AmazingFeature/Library/ShaderData/eee09c2cb646c0c38b211187387d8757/shaderGLES/d5e717bb7cf2bae6a3cf93a74511f2b5.frag",
			}),
		],
		images: [
			{
				...trailAsset({
					...noteAtlasAsset,
					path: "AmazingFeature/pass/skeletonTrail/image/1.png",
				}),
				width: 1008,
				height: 160,
			},
		],
	},
	{
		...defaults,
		"effectId": "7399497983944953128",
		"name": "几何拖尾 II",
		"resourceId": "7008079206181507615",
		"packageHash": "c36f0110c1e4d2e27243a4427ca6dbb9",
		"sheet": "symbols",
		"origin": [-0.3174630105, 0.1719571054, -0.2898077071, 0.1700769961],
		"tail": [0.142350897, 0.590092421, 0.476926804, 1.0],
		"head": [0.241235003, 0.241232499, 0.241232499, 1.0],
		"power": 2.0,
		"gain": 1.20000005,
		"bloom": 2.5,
		"inner": [0.347610891, 0.437467307, 0.118886098, 1.0],
		"outer": [0.404016107, 0.467992395, 0.153711796, 1.0],
		"outerPower": 0.5,
		script: trailAsset({
			...skeletonAsset,
			path: "AmazingFeature/pass/skeletonTrail/lua/SkeletonTrailScript.lua",
		}),
		controller: trailAsset({
			...stripAsset,
			path: "AmazingFeature/pass/skeletonTrail/lua/TrailRenderer.lua",
		}),
		shaders: [
			trailAsset({
				...ribbonAsset,
				path: "AmazingFeature/Library/ShaderData/04dd7c7e452ad92f3414751fb31cc182/shaderGLES/11eeb608b24e9a3a119d50ec9a84ad3f.frag",
			}),
			trailAsset({
				...spriteAsset,
				path: "AmazingFeature/Library/ShaderData/97206c7e34265bae3f6adda8f44f236c/shaderGLES/7fc37f972d5275fec18a3b0d6084f575.frag",
			}),
			trailAsset({
				...residueAsset,
				path: "AmazingFeature/Library/ShaderData/e9c756566d0cf88526f79cd0ad593a3b/shaderGLES/5c299890ef500a06295e9c1a5b5d6a92.frag",
			}),
			trailAsset({
				...screenBlurAsset,
				path: "AmazingFeature/Library/ShaderData/ef525ae978ff5a1b2ffd125638021f2f/shaderGLES/d970b666ab314d8a438293d14be6af28.frag",
			}),
			trailAsset({
				...bloomAsset,
				path: "AmazingFeature/Library/ShaderData/b27334bf40dfc93f7a863aa6bc819a22/shaderGLES/1ea7e0eba4a4d6d7bcb7497bad109bab.frag",
			}),
			trailAsset({
				"path":
					"AmazingFeature/Library/ShaderData/a742fc26c6324f8a6ea20a91b6e75e63/shaderGLES/86b615bc47720bb9acbaf5b09f3e89c3.frag",
				"size": 609,
				"sha256":
					"853eab44f97d38ec567237567fe2bdbad5f41a00cb7e478e8d477cf275aa84d5",
			}),
		],
		images: [
			{
				...trailAsset({
					...symbolAtlasAsset,
					path: "AmazingFeature/pass/skeletonTrail/image/saibo.png",
				}),
				width: 1134,
				height: 160,
			},
		],
	},
] as const;
