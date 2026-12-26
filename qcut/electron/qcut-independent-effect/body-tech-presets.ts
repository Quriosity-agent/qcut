export const BODY_TECH = [
	{
		family: "portrait-effect",
		kind: "body-tech",
		effectId: "7399498321083026740",
		name: "科技氛围 I",
		resourceId: "6989160173826740767",
		packageHash: "1c189e350b22281b58a6a1cd4d71025e",
		category: "34207",
		vip: false,
		defaultDurationMs: 5000,
		requiresMatte: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_color",
				defaultValue: 1,
			},
		],
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature/seq/back1b",
						prefix: "back1b_",
						digits: 2,
						width: 600,
						height: 600,
						frames: 14,
						size: 501561,
						sha256:
							"64ea935384c94e97db383841c9c88bc83ab9c3829f74c12d351bfedac95e0492",
						startIndex: 38,
					},
				],
				paletteAlpha: true,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 46573,
			sha256:
				"9282e478a77982e0055a107b48cb866a5eb26a736fee05ea9f6c9f963efc5aef",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8272d62eaa1cbf2c4587c5d8d04a4335",
					"shaderGLES",
					"8ab75f17da1e22f95b7f683ae2ff0da3.frag",
				],
				size: 1210,
				sha256:
					"8b4c53409584f3814c82ba42d9a9049f11feba099612e51dbd1c73f3821c9e99",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"520b1087bb0640b0a4244f4a61b18bf5",
					"shaderGLES",
					"a0c3c1f8ae31b36007df62e99b8a05b2.frag",
				],
				size: 3887,
				sha256:
					"90e32884ac8e04b36551fda2fe14eac182ed8c7ada8de18213f00ec3a9dc9b4a",
			},
		],
		layout: "pulse",
	},
	{
		family: "portrait-effect",
		kind: "body-tech",
		effectId: "7399498327785590068",
		name: "赛博朋克 I",
		resourceId: "6975112087659876895",
		packageHash: "0c2d28a353b9366c79ac37ddb245b57c",
		category: "34207",
		vip: false,
		defaultDurationMs: 5000,
		requiresMatte: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_vertical_shift",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_size",
				defaultValue: 0.5,
			},
			{
				key: "effects_adjust_color",
				defaultValue: 1,
			},
		],
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature/seq/back1a",
						prefix: "back1a_",
						digits: 2,
						width: 600,
						height: 600,
						frames: 38,
						size: 1301711,
						sha256:
							"e1cb209d00641ca8b36e4228666eaa1c9caf057426817fe7aa539461d99ecb4f",
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 24,
				strips: [
					{
						directory: "AmazingFeature/seq/1-biaoti",
						prefix: "1-biaoti_",
						digits: 5,
						width: 500,
						height: 500,
						frames: 50,
						size: 1002302,
						sha256:
							"7c09e3346c25876bac182f2f88c97313d189c386c5605b22f388ef1653788cf9",
					},
				],
				paletteAlpha: true,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 46359,
			sha256:
				"a0d9a102d5eb542910b29f1cb78b1c38e82a4252497f435f0fdfc6b7834ebddb",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"63e4ebb844b9f21470fd409eaacd2bd5",
					"shaderGLES",
					"d86005b49de0fd3ac4efbb3be1895849.frag",
				],
				size: 1210,
				sha256:
					"8b4c53409584f3814c82ba42d9a9049f11feba099612e51dbd1c73f3821c9e99",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"726ef589fe571016daa5f78d32d94c69",
					"shaderGLES",
					"53c03f83c3baab8b63737a73a2b764b9.frag",
				],
				size: 990,
				sha256:
					"65d46288813233e86226d29257656f5740f988137d728363cfa4ec6b89d0694d",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"89e0315af5e1324e9416807521b19485",
					"shaderGLES",
					"a234c57eec8bc4ea7aeeefbbf6408a42.frag",
				],
				size: 1484,
				sha256:
					"e637c174ca63a8d35ce4fda1638f6c6972fc48e4398a407227556d59bf60796e",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a7a6cc3ccc46358a8d7cb928cbc070ae",
					"shaderGLES",
					"6c40d476c67acd764d02d0f98cf47e0b.frag",
				],
				size: 4857,
				sha256:
					"0eca286dc5e97d7fc3ab43c723ab6d2b6855e3b2e0404fc7c02336c2c7791b02",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d585ffb58e663a0c93b25a9769dfebf1",
					"shaderGLES",
					"0bfe9f231848d13ff5f8988328ce4cf9.frag",
				],
				size: 3975,
				sha256:
					"bb2a666a45529e73671591741cccd96bc943be98f2f281d7b4a6f5ca09d5f9a2",
			},
		],
		layout: "cyber",
	},
	{
		family: "portrait-effect",
		kind: "body-tech",
		effectId: "7399497966148390184",
		name: "科技氛围 II",
		resourceId: "6982572496356643359",
		packageHash: "bb694b9bbcba859aa6313b9e049b8a00",
		category: "34207",
		vip: true,
		defaultDurationMs: 5000,
		requiresMatte: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_color",
				defaultValue: 1,
			},
		],
		streams: [
			{
				fps: 24,
				strips: [
					{
						directory: "AmazingFeature/seq/4-dianliu_2",
						prefix: "4-dianliu_",
						digits: 5,
						width: 360,
						height: 640,
						frames: 31,
						size: 1842508,
						sha256:
							"96a642ad22345f13692beb8cc7ee01728cc412a1b13e5a65ceb8995bc26c5c49",
						startIndex: 173,
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 24,
				strips: [
					{
						directory: "AmazingFeature/seq/5-huan",
						prefix: "5-huan_",
						digits: 5,
						width: 500,
						height: 500,
						frames: 29,
						size: 744645,
						sha256:
							"c1f7f188fd43ca47a9903f56e0543ad24186153d902e351d6a8e74c4706ce83e",
					},
				],
				paletteAlpha: true,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 46425,
			sha256:
				"078f3eda9fb692308cb2a17344db3720220d50b5c004be43dbbd691ef2847e07",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"413ed95a8c38efe873a839ee2a6635c7",
					"shaderGLES",
					"00d45fb32fab93a58eb7d934e5639c6f.frag",
				],
				size: 2500,
				sha256:
					"d584b2896ff0ae4d95c96690728263cbe37353094ad3dcfd06b8d68e433d18e2",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b34b6eb9d289930446eb53b77e8eb874",
					"shaderGLES",
					"9f6a4e50f1581c36397ab75ae6263577.frag",
				],
				size: 1208,
				sha256:
					"631f2f6aeb7267be4a26e34751bc0d0f4ed3436f2219d7b9b8bfc7060c7e08ce",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ff458636e37cb2f7f735cc5997c580f",
					"shaderGLES",
					"21c7c504aade7b02026e8ca0e629e7a1.frag",
				],
				size: 1484,
				sha256:
					"e637c174ca63a8d35ce4fda1638f6c6972fc48e4398a407227556d59bf60796e",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"af228dfedc561079993f1b7c73806e3c",
					"shaderGLES",
					"f4d3ef0842ed2ab9d1829b4777affe22.frag",
				],
				size: 4857,
				sha256:
					"0eca286dc5e97d7fc3ab43c723ab6d2b6855e3b2e0404fc7c02336c2c7791b02",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a276f60627fe3f841346ec9f4176bfbf",
					"shaderGLES",
					"839b50dab01b4c6b5c88f448c7b3342e.frag",
				],
				size: 3975,
				sha256:
					"bb2a666a45529e73671591741cccd96bc943be98f2f281d7b4a6f5ca09d5f9a2",
			},
		],
		layout: "ring",
	},
] as const;
