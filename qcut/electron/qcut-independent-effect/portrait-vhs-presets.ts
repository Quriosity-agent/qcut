export const PORTRAIT_VHS = [
	{
		family: "portrait-effect",
		kind: "portrait-vhs",
		effectId: "7399494088241761536",
		name: "VHS",
		resourceId: "7186955020313563685",
		packageHash: "7fa454f01d536a113112df58375e7ed6",
		category: "39264",
		vip: true,
		slider: "effects_adjust_luminance",
		defaultValue: 0.4,
		secondarySlider: "effects_adjust_intensity",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_distortion",
				defaultValue: 1,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 1,
			},
			{
				key: "effects_adjust_rotate",
				defaultValue: 0.5,
			},
			{
				key: "effects_adjust_speed",
				defaultValue: 0.33,
			},
		],
		streams: [
			{
				fps: 1,
				paletteAlpha: true,
				strips: [
					{
						directory: "AmazFeature_Glitch/seq/zhezhao2",
						prefix: "zhezhao2_",
						frames: 19,
						startIndex: 0,
						digits: 5,
						size: 3270806,
						sha256:
							"7647b3c70be6dfe79d1668a88a9db695860a9637757bf4f77f553a90dbd17e6b",
						width: 1000,
						height: 563,
					},
				],
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: [
				"AmazFeature_Glitch",
				"prefabs",
				"low_quality_AmazingFeature",
				"lua",
				"SeekModeScript.lua",
			],
			size: 6358,
			sha256:
				"bcd9fd3b9f5a3dabeaaf5cd2864085dfa8ab66d402015575e8f65c5f510023d5",
		},
		shaders: [
			{
				segments: [
					"AmazFeature_Glitch",
					"prefabs",
					"low_quality_AmazingFeature",
					"xshader",
					"pass0.frag",
				],
				size: 4851,
				sha256:
					"1595f4ce547e883d6fcdf309af817f7b3b32e51c25e4db7f84bc27fabf04a419",
			},
			{
				segments: [
					"AmazFeature_Glitch",
					"prefabs",
					"low_quality_AmazingFeature",
					"xshader",
					"pass1.frag",
				],
				size: 1723,
				sha256:
					"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
			},
			{
				segments: [
					"AmazFeature_Glitch",
					"prefabs",
					"low_quality_AmazingFeature",
					"xshader",
					"pass3.frag",
				],
				size: 1661,
				sha256:
					"a4f5d5900779819faea2ff336bf43f4dc7f59d8c3b67827d17c95d5ef55cfe1d",
			},
			{
				segments: [
					"AmazFeature_Glitch",
					"prefabs",
					"low_quality_AmazingFeature",
					"xshader",
					"pass4.frag",
				],
				size: 2306,
				sha256:
					"755a507584139d43fc54d210d3ebe7bb25ca716aedb40efd9e5a350abde72012",
			},
			{
				segments: ["AmazFeature_Glitch", "xshader", "gles2_yvsong1.frag"],
				size: 835,
				sha256:
					"2e99fb0231113b18cd70d5ed321d7ad4faa96e4f7ec1dfa5d540f36a826e98f1",
			},
			{
				segments: [
					"AmazFeature_Noise",
					"prefabs",
					"hightlight_blur_AmazingFeature",
					"xshader",
					"noise.frag",
				],
				size: 862,
				sha256:
					"d3688f82bbb2a780c242ce369fb7bfc698a2f3a75820e88271bcdb3966e8599f",
			},
			{
				segments: [
					"AmazFeature_Noise",
					"prefabs",
					"hightlight_blur_AmazingFeature",
					"xshader",
					"colDif.frag",
				],
				size: 11745,
				sha256:
					"73a10cd4106e1412422628884a1fa57edbe521824b354bd7817a08831df7a7e1",
			},
			{
				segments: [
					"AmazFeature_Noise",
					"prefabs",
					"strong_sharp_strongSharp_Chro",
					"xshader",
					"pass0.frag",
				],
				size: 1734,
				sha256:
					"7e975cd018914014ee23d53dfd3cacaafd1a84a4eea8b367db1a9faca381cc13",
			},
			{
				segments: [
					"AmazFeature_Noise",
					"prefabs",
					"strong_sharp_strongSharp_Chro",
					"xshader",
					"pass1.frag",
				],
				size: 568,
				sha256:
					"b1acdb046cd704c529fccc9ae62419538155c5784957f731d432e33197b81bb0",
			},
			{
				segments: ["AmazFeature_Sharp", "xshader", "pass0.frag"],
				size: 1778,
				sha256:
					"231a39247562d7aa23b991ce7c37094c4c462799ab028caa37cf341b2ed49729",
			},
			{
				segments: ["AmazFeature_Sharp", "xshader", "pass3.frag"],
				size: 1719,
				sha256:
					"edb5628ddc5b694c50dc41b4357e904a2cb70c170615efb20643fb48888c3068",
			},
			{
				segments: ["AmazFeature_Sharp", "xshader", "pass4.frag"],
				size: 2354,
				sha256:
					"b2755dd5a85c9c2940ab7f9bc6fec28cf9cfabcd5b83ef1e7eb563ed8711b067",
			},
			{
				segments: ["AmazFeature_Glow", "xshader", "outline.frag"],
				size: 4904,
				sha256:
					"1b81587a3cc6ef8994160dddc838322c0f1a291aa24ec7de6d14d4b305045fc9",
			},
			{
				segments: ["AmazFeature_Glow", "xshader", "outline.vert"],
				size: 968,
				sha256:
					"c4a596d1e1e1f44275f22b58a3d1d89f6c38219aa95f65d0d905463f69613a50",
			},
			{
				segments: ["AmazFeature_Glow", "xshader", "GaussX.frag"],
				size: 2154,
				sha256:
					"2e6e3d105e6ab8f722c3a0829f790e5a74e886723991bea36107fec25b99dba9",
			},
			{
				segments: ["AmazFeature_Glow", "xshader", "GaussY_2.frag"],
				size: 1852,
				sha256:
					"ddb173e0533e02bbe146ac68dd25849619fcabdc1202693888c7d404fd10e3f5",
			},
			{
				segments: ["AmazFeature_Glow", "xshader", "final.frag"],
				size: 11144,
				sha256:
					"5adacfc1e7e6c62bd35529d0892ab02d1315d5fdcd6c510c8f662f95b6ffe217",
			},
			{
				segments: ["AmazFeature_BlueLight", "xshader", "highlight.frag"],
				size: 2988,
				sha256:
					"7edb20c073310ca9c6dc460e36b74e675f7d28714537a5211a64f420ee50b3e4",
			},
			{
				segments: [
					"AmazFeature_BlueLight",
					"effects",
					"MotionBlur",
					"MatAndShader",
					"motionBlur.frag",
				],
				size: 2586,
				sha256:
					"d3adc28375c44c818245c69eff9c195fe88ba131a57b189f314868fb7f8d20e3",
			},
			{
				segments: ["AmazFeature_BlueLight", "xshader", "blend.frag"],
				size: 1845,
				sha256:
					"f729dd866279e9f07b57c6ecba45df1d65491b840387226f7cacf882eb48263f",
			},
			{
				segments: ["AmazFeature_BlueLight", "xshader", "highlight.vert"],
				size: 1002,
				sha256:
					"8a7678600a6777c38d76b44015a75d84ff1c2d9491cd686a13afa76e54219f6e",
			},
			{
				segments: ["AmazFeature_Filter", "xshader", "filter.frag"],
				size: 2336,
				sha256:
					"aa4841b37739abe367d76e128f8dda3abb8847959ee1c91db84fdfac12588de9",
			},
		],
		images: [
			{
				segments: ["AmazFeature_Glitch", "image", "1-1-9.png"],
				size: 7039,
				sha256:
					"b645207933b7e9873b8b4577069873c6a45e68d6f6bce64415e7ad76eb3ac5f0",
				width: 360,
				height: 360,
			},
			{
				segments: ["AmazFeature_Glitch", "image", "3-4-4.png"],
				size: 19141,
				sha256:
					"85694d11ed177a89cac1945e185747ea4c211594c69b43fd73cced9fe8f7d0b4",
				width: 360,
				height: 480,
			},
			{
				segments: ["AmazFeature_Glitch", "image", "9-16-5.png"],
				size: 20494,
				sha256:
					"ff95426999622b52e3613275ff7d948519a0ed11f1bdd5f069a580b6c1f17c80",
				width: 360,
				height: 640,
			},
		],
		cubes: [
			{
				segments: ["AmazFeature_Filter", "texture", "filter_skin.3dl"],
				size: 58246,
				sha256:
					"c618be38b9dd0196c30f710f6a9de24130f9597b66d62ba2ca259321d55e5029",
			},
			{
				segments: ["AmazFeature_Filter", "texture", "filter_bg.3dl"],
				size: 59154,
				sha256:
					"2658a556418ceebd5a7bbaa155d7c9011516c180f8a787e9e66a13ee6bee6bef",
			},
		],
	},
] as const;
