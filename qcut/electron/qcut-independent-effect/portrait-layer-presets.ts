export const PORTRAIT_LAYERS = [
	{
		name: "闪光灯 II",
		effectId: "7399476435255168271",
		resourceId: "7143919857539486238",
		packageHash: "e5dfdc3e728844f909121e08191a7b58",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "flash",
		category: "5913750",
		slider: "effects_adjust_speed",
		defaultValue: 0.3,
		secondarySlider: "effects_adjust_intensity",
		secondaryDefault: 0.65,
		extraControls: [
			{
				key: "effects_adjust_distortion",
				defaultValue: 0.5,
			},
		],
		script: {
			segments: ["AmazingFeature_mask", "lua", "SeekModeScript.lua"],
			size: 1670,
			sha256:
				"0a1912206b428ad361d0e7afe1c126ab904c43da22ddad5ad7183f3750a68a53",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature_mask",
					"Library",
					"ShaderData",
					"bc3fe8b3a2d0ffab2d0845c3e5daaa7e",
					"shaderGLES",
					"987ee2a595fe9b4e989e9f54e212c4af.frag",
				],
				size: 14780,
				sha256:
					"5434b4376716eb09604f327ee5e32a5a4cbd9fb0d68f230c26f151bf1618d887",
			},
			{
				segments: [
					"AmazingFeature_blue",
					"Library",
					"ShaderData",
					"6cc26dd72b7a61fa7f2e3601971e5929",
					"shaderGLES",
					"e90cfb9cb5d4618cd1a6cceb902e9742.frag",
				],
				size: 13509,
				sha256:
					"4917ac0e721a5acb87bce7d78d373a0b905d65da79862584f9e7039f4a65a3fa",
			},
		],
		images: [
			{
				segments: ["AmazingFeature_mask", "image", "filter.png"],
				size: 203366,
				sha256:
					"83417091f21534e57481736b1adf5ba2a3e2aa1b21caa3d38e998ffbde13e78d",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature_mask", "image", "filter_bg.png"],
				size: 225427,
				sha256:
					"b751dff39f6c616705a5d786017dd15e4c82a66e13b083f6d23ee2e41228ae06",
				width: 512,
				height: 512,
			},
		],
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature_blue/seq/a",
						prefix: "a",
						startIndex: 0,
						digits: 1,
						frames: 79,
						width: 720,
						height: 720,
						size: 534404,
						sha256:
							"1cf3576d51d01d189b33c297c0a391875a726ee3a0a1c31527274b1874f1650e",
					},
				],
				rgbaAlpha: true,
			},
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature_mask/seq/zz",
						prefix: "zz_",
						startIndex: 0,
						digits: 4,
						frames: 79,
						width: 720,
						height: 720,
						size: 1284719,
						sha256:
							"bb19fcbc4a1cce2fe9ac742c09a35122f41e49ba172209c76300eec6450bcdda",
					},
				],
				rgbaAlpha: true,
			},
		],
	},
	{
		name: "灿金彩带",
		effectId: "7399493327046855988",
		resourceId: "7308706488686481947",
		packageHash: "de3161421b4aa294af96795141d8e52c",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "gold",
		category: "5913750",
		slider: "effects_adjust_texture",
		defaultValue: 1,
		secondarySlider: "effects_adjust_speed",
		secondaryDefault: 0.4,
		extraControls: [
			{
				key: "effects_adjust_luminance",
				defaultValue: 0.33,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 0.25,
			},
		],
		script: {
			segments: ["AmazingFeature_mask", "lua", "SeekModeScript.lua"],
			size: 1667,
			sha256:
				"cfc25ac164c09db1fe7f97126be7b7c7bdd751ae20f515f5238a7be334a2221c",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature_mask",
					"Library",
					"ShaderData",
					"03438e547492d2a5fe2609f8f525b6d0",
					"shaderGLES",
					"b4909111dca091d8570cfaed5dfa6da0.frag",
				],
				size: 14676,
				sha256:
					"0d5c2f610befaceb8e2c67393b0769a53dabe8e86d20ba253f526b8799159c48",
			},
			{
				segments: [
					"AmazingFeature_blue",
					"Library",
					"ShaderData",
					"456cae1eff9f709f7be946aca76827c1",
					"shaderGLES",
					"744ee9512e00521eb0ed6ced8c44aebe.frag",
				],
				size: 13491,
				sha256:
					"ef83e45b61c651ad54c2fdfee2756aa76a67d42480c046066c735eaa52308bc6",
			},
			{
				segments: [
					"AmazingFeature_seq",
					"Library",
					"ShaderData",
					"99a5ceba3364f097f431a7bfb3167de8",
					"shaderGLES",
					"95880e656be85bcc2d9ffa5e40db1b81.frag",
				],
				size: 11771,
				sha256:
					"2772e4ac6e11459b68f41eeeba52872780b3cc5bdb3fa75d75b3e25af5bac6fb",
			},
			{
				segments: [
					"AmazingFeature_seq",
					"Library",
					"ShaderData",
					"aa139beaa804a09c0c1e173248a75b9d",
					"shaderGLES",
					"8c8c56f7e554961ebc753235d18c0732.frag",
				],
				size: 13012,
				sha256:
					"1fa7e417c5e0f9529627b13334505a0354d31b4d535e574ec7cb8c676f46e0d0",
			},
		],
		images: [
			{
				segments: ["AmazingFeature_mask", "image", "filter.png"],
				size: 203366,
				sha256:
					"83417091f21534e57481736b1adf5ba2a3e2aa1b21caa3d38e998ffbde13e78d",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature_mask", "image", "filter_bg.png"],
				size: 225427,
				sha256:
					"b751dff39f6c616705a5d786017dd15e4c82a66e13b083f6d23ee2e41228ae06",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature_seq", "image", "filter.png"],
				size: 104484,
				sha256:
					"718cf43a1ea6d26ea9aa85cadaa893484de5c8f2d38bc34ca6590c26ca00f8af",
				width: 512,
				height: 512,
			},
		],
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature_blue/seq/a",
						prefix: "a",
						startIndex: 0,
						digits: 1,
						frames: 79,
						width: 720,
						height: 720,
						size: 534404,
						sha256:
							"1cf3576d51d01d189b33c297c0a391875a726ee3a0a1c31527274b1874f1650e",
					},
				],
				rgbaAlpha: true,
			},
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature_mask/seq/zz",
						prefix: "zz_",
						startIndex: 0,
						digits: 4,
						frames: 79,
						width: 720,
						height: 720,
						size: 416900,
						sha256:
							"a8acc59eb2a0241694c1580d3742f3fb17b103e421cc482314a269961319c21f",
					},
				],
				rgbaAlpha: true,
			},
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature_seq/seq/confetti_back",
						prefix: "confetti_back",
						startIndex: 0,
						digits: 3,
						frames: 128,
						width: 500,
						height: 500,
						size: 633410,
						sha256:
							"920032223b05febffe4c4d7fdd5ff44f89ba6f2bba7bbcb78f6bd6b1811c2bc8",
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature_seq/seq/confetti_front",
						prefix: "confetti_front",
						startIndex: 0,
						digits: 3,
						frames: 128,
						width: 700,
						height: 700,
						size: 7078890,
						sha256:
							"98b7a3aa9458a905491018f3d6d5953772e77719fa438d0e876eed4d6390df62",
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		name: "卡通渲染",
		effectId: "7399496208324005154",
		resourceId: "7358012370125328937",
		packageHash: "df4aa4e4acac34434a60594b29df61d5",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "toon",
		category: "5913750",
		slider: "effects_adjust_size",
		defaultValue: 0.3,
		secondarySlider: "effects_adjust_blur",
		secondaryDefault: 0.4,
		extraControls: [
			{
				key: "effects_adjust_color",
				defaultValue: 0.9,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 0.75,
			},
			{
				key: "effects_adjust_range",
				defaultValue: 0.3,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 5080,
			sha256:
				"0b8179ee09ca9615948e00a36d0cef86d5993986876efb09f86124edc1b3f1c9",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"418137a6e0c8fa369cd5d824a116e811",
					"shaderGLES",
					"19b87f72e181c27a34980b0ccb5204bd.frag",
				],
				size: 1642,
				sha256:
					"f1f0f535eb043c9254512aa3b2bee38780e1b99b356040fa6038c9230e0de483",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"00451f1b424b0bca9c5ad086184c335f",
					"shaderGLES",
					"73a15b160c5f56977eb4a8c6735a2f7b.frag",
				],
				size: 3509,
				sha256:
					"d0220422f276ea48b6e8f19d110fb95c7eebeae3c64d4b73ecffbe78092b5065",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0a2a707b83cf1cc9fae1ee1465c5491d",
					"shaderGLES",
					"78a9c22cf0fcd583f8c9052375d4c8aa.frag",
				],
				size: 2172,
				sha256:
					"a56e349aecdc358b72e6c50d1e198903bb83e24ad33a2e98070054d3485950bd",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e7f0ce56bf218cfdc5f865b0daa2fc1c",
					"shaderGLES",
					"f20b5c7fbb5788ad308b8a6295fd494d.frag",
				],
				size: 1642,
				sha256:
					"c6db134a8c11311a0f16016459025212f3a844d52a3233622b268ff6a073c8a6",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"58db853f8767b399b23198056c722527",
					"shaderGLES",
					"9b0f4ecaf3905658a1a684e08c03497e.frag",
				],
				size: 2034,
				sha256:
					"7862abb0b90d9fa33e6ec5e872b407c31489b8d8c4914a62d4ba154d0ad2c6db",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4677dbe5c571ed9f29e252002378cd55",
					"shaderGLES",
					"79500923fe8d7e87f03ec35e5463357e.frag",
				],
				size: 2194,
				sha256:
					"24303e036bdcf962a76150cc6c78d8fe61a6149367641695cc5e906fe2578c43",
			},
		],
		images: [
			{
				segments: ["AmazingFeature", "image", "color.png"],
				size: 5187,
				sha256:
					"b58b18e718e7396d66227c6e1620245bcd75f06300c23a4846387d1d33ed2eef",
				width: 750,
				height: 10,
			},
			{
				segments: ["AmazingFeature", "image", "filter.png"],
				size: 304542,
				sha256:
					"f9d53fd4263b5c1c1b28444035bd294be089f40192f2bcc0162a3481eb0cf350",
				width: 512,
				height: 512,
			},
		],
	},
	{
		name: "背景旋转",
		effectId: "7399497258045050147",
		resourceId: "7083387715969880584",
		packageHash: "4d06bd63f1081afc85f5c62833f64ee0",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "spin",
		category: "39539",
		slider: "effects_adjust_range",
		defaultValue: 1,
		secondarySlider: "effects_adjust_noise",
		secondaryDefault: 0.15,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 0.6,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 4500,
			sha256:
				"aab2352b72ea986ceb2b0e17342a7063a0c6700b40d1bb318ac60fcbf15e5b95",
		},
		shaders: [
			{
				segments: ["AmazingFeature", "prefabs", "particles", "fshader.frag"],
				size: 2509,
				sha256:
					"bbe9da1aab277930f6fc8d4b60eec9916f263ede81ff5998426885e810c280ea",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"srcMergeMatting",
					"fshader.frag",
				],
				size: 3276,
				sha256:
					"68acabab7e853f83974bbe2d8af89a4fbb6cc90701935814abd02e17057b0007",
			},
		],
		images: [],
	},
	{
		name: "移形幻影 II",
		effectId: "7399497384084000000",
		resourceId: "7194734891353772603",
		packageHash: "d47ef86257f3135445412c32f59e4d51",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "lateral",
		category: "5913857",
		slider: "effects_adjust_speed",
		defaultValue: 0.5,
		secondarySlider: "effects_adjust_rotate",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 1,
			},
		],
		script: {
			segments: ["motionBlur", "lua", "SeekModeScript.lua"],
			size: 4902,
			sha256:
				"2d6f52a338d6be0daffe347c8638004d08c2d436216038fd135d8a2c6c5664be",
		},
		shaders: [
			{
				segments: [
					"motionBlur",
					"Library",
					"ShaderData",
					"c38eaabf51eb707e7d49bdce03c11ce8",
					"shaderGLES",
					"9f99ca84ae51924cbc97274d7e12fee0.frag",
				],
				size: 1837,
				sha256:
					"9b71ec1a7724d6eeef18f465fbab722c69e924c67b0349d5ac3d42a2e1809dac",
			},
			{
				segments: [
					"motionBlur",
					"Library",
					"ShaderData",
					"a02f422a5c1e2c53590e21f7a41181c2",
					"shaderGLES",
					"971611ca5958b2daca75aafc6087ed48.frag",
				],
				size: 311,
				sha256:
					"c13926add3838f109292b644cbd5ab83e43b6d744b5abe2174a70eb9cdac94a6",
			},
			{
				segments: [
					"motionBlur",
					"Library",
					"ShaderData",
					"6d149941439be5f93b382af5f9aeaf1b",
					"shaderGLES",
					"8771279c5f3997076838eb817449d183.frag",
				],
				size: 2098,
				sha256:
					"5e2831cb5b0604771e213ac9ddefc1736dabd99a0c40b36a77a10033691bd8aa",
			},
			{
				segments: [
					"motionBlur",
					"Library",
					"ShaderData",
					"a15b2cae1435b7017bfa79429f269dce",
					"shaderGLES",
					"1bdd74c67ccdfc69d8017be23ecdfdf2.frag",
				],
				size: 2162,
				sha256:
					"9def0906bfef20689a31730259daf7ebb032f5037d32597c52db3dbd465a5fcb",
			},
		],
		images: [],
	},
	{
		name: "左右摇晃",
		effectId: "7399497502606527759",
		resourceId: "7166435460321907207",
		packageHash: "ba0b5f16c0adb3330cb7b96cacef2852",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "portrait-layer",
		layout: "rock",
		category: "39539",
		slider: "effects_adjust_intensity",
		defaultValue: 0.6,
		secondarySlider: "effects_adjust_distortion",
		secondaryDefault: 0.25,
		extraControls: [
			{
				key: "effects_adjust_speed",
				defaultValue: 0.4,
			},
			{
				key: "effects_adjust_sharpen",
				defaultValue: 0.5,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 2976,
			sha256:
				"679bf532933e7483283e17bbfa7b586d45d69e88cd37fd7618e2573b160813a5",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"182c351331f885c9325d07403af01493",
					"shaderGLES",
					"f532ca2c0afb3d7c748029cef894f647.frag",
				],
				size: 900,
				sha256:
					"d2f294e527d8c08572576e2935a77c2bc3de45a8c14fe274f87d2edcc7ac28e9",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a8b21e086bf86a00d1e1bdae69337484",
					"shaderGLES",
					"baf8e57746fab770b6ef9e64b61595e5.frag",
				],
				size: 430,
				sha256:
					"9c374786206d1126100eeefd2340fc93c071668adb04417effa84553e2e9ef28",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"951e396b31d3ede5a16cfe5d7a161ebe",
					"shaderGLES",
					"0286964594f54746574312780004819f.frag",
				],
				size: 1192,
				sha256:
					"e406bebbbeeee10384840aa4b198103688088e87b9df224e89b5bb78402d4dd5",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a94cc3af409c1aaa7c51cd30742c9b6a",
					"shaderGLES",
					"fefe9d8dd667d477f0029b5de2a55348.frag",
				],
				size: 285,
				sha256:
					"ab4634b07a2f72d7e74d7b0b9e3a9eb3aa305a063cde60070047ff87b3631c28",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5c54fafe23fdd4348b6d93b29475b8ed",
					"shaderGLES",
					"b522cf38633e7eead2d69eb4a4babbc0.frag",
				],
				size: 2157,
				sha256:
					"8d3416bd914215632aac2a929e1db0201aed892f4bbf0b4e789ccc72bfe568cf",
			},
		],
		images: [],
	},
] as const;
