export const PORTRAIT_DIGITAL = [
	{
		family: "portrait-effect",
		kind: "portrait-digital",
		effectId: "7399493633394674996",
		name: "W830",
		resourceId: "7226197862529372731",
		packageHash: "64dae88c88ec2a9057dbab47d2c2c5de",
		category: "5913750",
		vip: true,
		defaultDurationMs: 3000,
		requiresMatte: true,
		slider: "effects_adjust_intensity",
		defaultValue: 1,
		secondarySlider: "effects_adjust_filter",
		secondaryDefault: 0.8,
		extraControls: [
			{
				key: "effects_adjust_blur",
				defaultValue: 0.7,
			},
			{
				key: "effects_adjust_luminance",
				defaultValue: 1,
			},
			{
				key: "effects_adjust_sharpen",
				defaultValue: 0.8,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 5016,
			sha256:
				"7e0dc6569ab3aa1bf9fd6196699fc42b442ec26b696906d730263fed639f863b",
		},
		shaders: [
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"e58a16130a6cc49853625e8bd15110ff",
					"shaderGLES",
					"a3272a2552b4480ab1b00f86af8dc016.frag",
				],
				size: 474,
				sha256:
					"f2792517233153221fb1f6630f723ae6ad705cffd7faa56f64a203fb3fac96f4",
			},
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"d0c76fb8c62743db780d2d6319d0d272",
					"shaderGLES",
					"cce5e7c01e8569f4cdd3a1ed8a833b4e.frag",
				],
				size: 1605,
				sha256:
					"0774a45c1ce69275553401829443280a5cff66cb05810bde9351ef4bfb071125",
			},
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"624f2c14b808aa401f212550aee2a2e2",
					"shaderGLES",
					"dcda955240349cbd01463379fa1cad50.frag",
				],
				size: 708,
				sha256:
					"48c0d9876df9053ce615c34bc89a0c727fde8ca167e2825d8cca0f6a857298bd",
			},
			{
				segments: [
					"softLight",
					"Library",
					"ShaderData",
					"12d22f40de4c070b991720afbb3a9f60",
					"shaderGLES",
					"4142b326640ebfda54a34f290fe4b06e.frag",
				],
				size: 2058,
				sha256:
					"776e89a0bc862ea9c4b13a263645283dc0a48ecc03738d2a71f60564b7722aa2",
			},
			{
				segments: [
					"softLight",
					"Library",
					"ShaderData",
					"f09a6e8426ee6ac1beaecc8efa82514f",
					"shaderGLES",
					"c3167c7719b45323cb950b92a83fb9b2.frag",
				],
				size: 1697,
				sha256:
					"1a072f8f818dcc67f4e1f59464f12161517ba33662827f56ab4b8d68a0488fea",
			},
			{
				segments: [
					"softLight",
					"Library",
					"ShaderData",
					"ea73955be8ddc960ef6136cda8cb1b75",
					"shaderGLES",
					"10c698bd1ae7aaac1c0f1164d8337ca1.frag",
				],
				size: 7732,
				sha256:
					"5398e69fc285461a6017a79c7ee608db1344344890e7ab884c52a487014a5cf8",
			},
			{
				segments: [
					"AmazingFeature_Skin",
					"Library",
					"ShaderData",
					"9e7ec47175806272452e5dd7981856af",
					"shaderGLES",
					"d9f4ec9ec0e6ea59c62f68ea3f79f78e.frag",
				],
				size: 2091,
				sha256:
					"3576e5b4ba3d0c9a9e8cd4b013af2ff991718e59b413df9d79f711c6d6398167",
			},
			{
				segments: [
					"oilPaintingTexture",
					"Library",
					"ShaderData",
					"a9d874092f38cdfaad0dde42885aa328",
					"shaderGLES",
					"08f88cbf52dcc5d466f00af9429491cc.frag",
				],
				size: 337,
				sha256:
					"2b047be97c65ace28b91ac1fed6c8e2fee10d32a17bd83c56a1c50445284a80e",
			},
			{
				segments: [
					"oilPaintingTexture",
					"Library",
					"ShaderData",
					"b14037d25146334f0791632807f1a9a9",
					"shaderGLES",
					"dc8f3e9ac746d2d32af614d12e56a2c2.frag",
				],
				size: 409,
				sha256:
					"958ef2e911477832eca6c8f3eee39ebbf46207cfdf666d250fc3a683a3822948",
			},
			{
				segments: [
					"AmazingFeature_noise",
					"Library",
					"ShaderData",
					"0d23f14dc35075577c824b4d518f3dc6",
					"shaderGLES",
					"b5b22740257de94491a7eaf57c4f84c5.frag",
				],
				size: 11693,
				sha256:
					"f56a845124f59e4c25b15a576bcd5543d7021967927da0727ac835431a01d3c9",
			},
			{
				segments: [
					"AmazingFeature_blur",
					"Library",
					"ShaderData",
					"74a0f4af7ad112375470e87784514e25",
					"shaderGLES",
					"4529fbbc98d420b7880a136a68142a3d.frag",
				],
				size: 756,
				sha256:
					"bf6c12feccc810e3fdca05a2fbd34af3fe5e921692e94c5517e815f7d01825b0",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3049d45d3e3329161a3d432ffe4f8fc4",
					"shaderGLES",
					"235f8b220ac0b2466247dcbff2cc7dce.frag",
				],
				size: 1470,
				sha256:
					"1dd6b2951b4335e413cc17d02bad50e0d6367067ca46fca1a94fb0b974d8a85a",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7c2bd69c44dd0b9e930289c93f0630ff",
					"shaderGLES",
					"9bdcedb49fe75c95922ce8402f4ec71f.frag",
				],
				size: 1468,
				sha256:
					"fcaf7950b1ef85a2c4b513fce01c1f2efc27e3da5a92ecdef784d92bb85bc876",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6aa18e43b5c87afe7176111b684b0854",
					"shaderGLES",
					"79381fa6708dbe90a2c4a77d16443857.frag",
				],
				size: 1538,
				sha256:
					"b94ad067e2d45b60a04bef012b7909290e4d339cda7b0adb9326f309ca8e8e96",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"920a62ce3c4ba6107b2f5ed059529104",
					"shaderGLES",
					"a0de48d83a7cc5d6886a8df503384c3a.frag",
				],
				size: 1467,
				sha256:
					"9f0234daa86e78e860d3fb7599ada1f69fa3ab1dec0dedb835e465cacffa3198",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e0fde0e2e72df5c1d0fefe937947f24c",
					"shaderGLES",
					"d421702df7981471b9d68f755cb96a7f.frag",
				],
				size: 1468,
				sha256:
					"2de404fe04de5d10d3bce3da9738f420100404f406e5452788500ce9698ae0b2",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bf9005d90772c0cf85f74197539aff1e",
					"shaderGLES",
					"44a28f9ce7ef6829b90845d70862cb80.frag",
				],
				size: 865,
				sha256:
					"39960b65c690bf681a4c0fcd0a82f60c6ea85c8ec4c00e40c56ba824596bbc6c",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2655f7fbe4685fd29bbc8193d13a584a",
					"shaderGLES",
					"b942b7f0ef1d9a5f2ce4e7cf901dd1cc.frag",
				],
				size: 358,
				sha256:
					"f90e291894c71c35dca746394075a0e2db9d886bc7dad0c140394f1c85f9f1dc",
			},
		],
		images: [
			{
				segments: ["AmazingFeature_Skin", "image", "filter_bg.png"],
				size: 250898,
				sha256:
					"a494894986d587d99298b540b7a0b3f372e39119e7ff2d8afa8111e6081a8bbb",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature_noise", "image", "noise.png"],
				size: 4938,
				sha256:
					"90f41ac5e8eeb20c990eb14d28849e3a5a041935c97900443f7505342ffc3929",
				width: 720,
				height: 720,
			},
		],
		controller: {
			segments: [
				"strongSharp",
				"prefabs",
				"strong_sharp_strongSharp_Chro",
				"lua",
				"SeekModeScript.lua",
			],
			size: 2361,
			sha256:
				"8e31795bae2dbd8a3e02522e8de7447d91fcb5ed6a6694878faa95436529bc26",
		},
	},
] as const;
