export const SEEK_LIVE_INTRO_PRESETS = [
	{
		"family": "seek",
		"kind": "live-intro",
		"effectId": "7395413371228605736",
		"name": "实况开幕",
		"resourceId": "7367289783153857024",
		"packageHash": "0774893e86e723b2bb0fdc51456fab1e",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.3,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/f3276b6a6e0f8bdf9ff728a2ce29f850/shaderGLES/37a2b5e90bda0c2076c1e2695f8e8461.frag",
			"size": 4511,
			"sha256":
				"a01db1451dcb82453374d6fd4589a77fc2144ac4adfbda1f0efebaa2b40844c4",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/4f243c5c313951a0ef292e4a6664b965/shaderGLES/7650dce06bd17d42489cf205054ddbc7.frag",
				"size": 1262,
				"sha256":
					"a5b6ca18ef4bd7c27ff076656d4e5c77ec7aeddc14f713e81df78d77252c69d5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ddcda8cd001d63d63933788a1d527a9a/shaderGLES/84f379e13f2a736d7c09ed52d0d7b453.frag",
				"size": 3351,
				"sha256":
					"fa7e3247ed3faef9abc6a0a0a80b8d9747e6334ae68ade8f3ba34f79fac59127",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/087c38c82b661f80d1e47c1ac0a723c2/shaderGLES/f701ed4470dae879f653a26da1ec9f76.frag",
				"size": 3351,
				"sha256":
					"9a9767111df5ebf7e2294ff46191263211acba225a4e29fbde8cd9c340329445",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/219480df6572463c66aed007ebc2dc6d/shaderGLES/1765b74c3167e88b82ea6ebc9390e424.frag",
				"size": 754,
				"sha256":
					"64c98668cf2be182145ba2a540005661c8372867e3191f0e453107af8de5dbff",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2f9ca391e55adcb83e381725c8225341/shaderGLES/58dffaec191eff17f7e0862ce346be3b.frag",
				"size": 323,
				"sha256":
					"e16fc5e0008f743fe2eea952615121edec9c395f7b9d0de7634b144d911a746b",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 34093,
			"sha256":
				"3a783f8cdc143e9a20a63da760863306bcbc1fcca0d5b1942897f527b5172c15",
		},
	},
] as const;
