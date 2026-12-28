export const BODY_NEON = [
	{
		family: "portrait-effect",
		kind: "body-trail",
		sheet: "neon",
		category: "34206",
		vip: false,
		requiresMatte: false,
		defaultDurationMs: 3000,
		name: "霓虹特技",
		effectId: "7399497771880942848",
		resourceId: "7389546043534217778",
		packageHash: "3dccdad44449cc15418a52373d459e9a",
		slider: "effects_adjust_size",
		defaultValue: 0.51,
		secondarySlider: "effects_adjust_horizontal_chromatic",
		secondaryDefault: 0,
		extraControls: [{ key: "effects_adjust_range", defaultValue: 0.5 }],
		images: [],
		timeline: {
			segments: ["AmazingFeature", "lua", "anim", "SeekModeScript.lua"],
			size: 6492,
			sha256:
				"eff02cab9c38b1ee1373d5ff889b6c4a2faae655638904f37a130c403e0d780f",
		},
		script: {
			segments: [
				"AmazingFeature",
				"pass",
				"skeletonTrail",
				"lua",
				"SkeletonTrailScript.lua",
			],
			size: 8173,
			sha256:
				"6e4cd726e265069bbc1fa1f6e4e7101d4f3cd11ee17ed675f5f983dcf0409a0b",
		},
		controller: {
			segments: [
				"AmazingFeature",
				"pass",
				"skeletonTrail",
				"lua",
				"TrailRenderer.lua",
			],
			size: 6310,
			sha256:
				"78db1075f88af2d6d9536b20ebb5c408bc6ae3568b854a57f3bb3c6cdecdab64",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"68a2bcf10251da46f7bfad08fa2f4273",
					"shaderGLES",
					"8dca0db02ab16892077f0f727dfb096d.frag",
				],
				size: 3355,
				sha256:
					"2b9d5ac476747229f2301c0b094b966db2050018fd2dfa4baff75d612d15b48f",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"920ac389a5f4b82408b49dad3a139192",
					"shaderGLES",
					"8e90ad77e3130d93b107fc87961f89ca.frag",
				],
				size: 375,
				sha256:
					"117d69a03fd451a641eb6880d751ae84acca5fe5c3864f30f5958cf7a965497d",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e8b6235fd75283fbd0626d37b2d07b26",
					"shaderGLES",
					"a6a1db154bb26f78ceebb804e091ea47.frag",
				],
				size: 1449,
				sha256:
					"f9b50f0edf9fe7cbb707da689b92532436c5efcc8973d7e762ed5a567a45b911",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cccadf048cf94b23340cd863d7852b48",
					"shaderGLES",
					"b96f5d073d4009e553cf3660429d829a.frag",
				],
				size: 12205,
				sha256:
					"40886fb06053af0782b9e075bc8c79b315935d33ff4bed3fae2e65aafbdec6b9",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bed538f6a01e22032162137ebd9354d8",
					"shaderGLES",
					"98e68d73a9b8bc81ebd52dbe17e9989b.frag",
				],
				size: 8670,
				sha256:
					"738b64fe73f8c270d20fc398cb7df4f3429c08e39056c35b9f3b226229ef358e",
			},
		],
	},
] as const;
