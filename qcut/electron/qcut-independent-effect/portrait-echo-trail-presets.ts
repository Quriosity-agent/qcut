export const PORTRAIT_ECHO_TRAILS = [
	{
		family: "portrait-effect",
		kind: "portrait-echo-trail",
		effectId: "7399499313476341032",
		name: "闪影",
		resourceId: "7090458377901314568",
		packageHash: "edf36c7aae657c9e77932048534be3ce",
		category: "34207",
		vip: false,
		defaultDurationMs: 3000,
		requiresMatte: true,
		slider: "effects_adjust_intensity",
		defaultValue: 1,
		secondarySlider: "effects_adjust_blur",
		secondaryDefault: 1,
		extraControls: [
			{
				key: "effects_adjust_speed",
				defaultValue: 0.33,
			},
		],
		script: {
			segments: [
				"AmazingFeature",
				"prefabs",
				"radioactive_shadow_AmazingFeature",
				"lua",
				"SeekModeScript.lua",
			],
			size: 13111,
			sha256:
				"c1af6dc1e5a93792b97d5e16bf918baed85cdfd09c5b5e6cb165c6027b6a2613",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"273c72bdd7b93d34070e67002e96adc0",
					"shaderGLES",
					"42e22ff7f816badd33151cc673937b2e.frag",
				],
				size: 355,
				sha256:
					"03605d0548669892c322e58c26d061901d2f25721688e2991a8240c416662454",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5849d4a8390730556c5f4663abeab700",
					"shaderGLES",
					"1afe1f18b60ece325fe70c437821181b.frag",
				],
				size: 728,
				sha256:
					"14e5c1e69f33dbe0d808afbc596c4817eb1768dd2fc9851c3b018d80d5a7f090",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b71c635588acf52a2d8a9ddaf0b84835",
					"shaderGLES",
					"f9d6fc9e514d4ff008895466e86873eb.frag",
				],
				size: 385,
				sha256:
					"c6e8393af7ed1b26c92e272c5492cd8fd834818bc82d1e18b5cca6735fd73c44",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c0e4d2f27d45d3fa620ff13d29073800",
					"shaderGLES",
					"603a4866ac4f91ba23b44bd4dbe7a7a9.frag",
				],
				size: 195,
				sha256:
					"4aaac276da7f5bd9d3fbfc515f8bd02e371a68458349b196f535bba8a4da0dba",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7f63957e7b50ded5fe1de34a008cb1f1",
					"shaderGLES",
					"be11e24bf1b85124d8162080231e4b06.frag",
				],
				size: 1597,
				sha256:
					"0bdebf0451b432eaea5d29a823bafffb9f972f123459c33404442a8ca1340c74",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4e2dc9c8ca9965347ed907422a3951d2",
					"shaderGLES",
					"c075838d7a5ada8f54560ae38edce541.frag",
				],
				size: 1523,
				sha256:
					"df25cf97e591a2d007a1e95cab766213f9a7eec9142eb58a832f1a2644efa73b",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"94e8fbe6483948383a6c967fddbd3a46",
					"shaderGLES",
					"f9a09acbf68af1cc6e1ee39b50d37857.frag",
				],
				size: 1523,
				sha256:
					"9a474934c37e1dd11d0f97e6455f185e0a6e89aebb9be793c18fddf681d3f639",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ab7de4865882dbf699388928a966a9a",
					"shaderGLES",
					"1115e6b4df083bfc5ad1fa94f8056a55.frag",
				],
				size: 4912,
				sha256:
					"f039dfb910af80f7958210b8af52ab7a8eb153bada657110f7c102951f90d655",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6abc5d6cd381ef30b8fe884e80f9479e",
					"shaderGLES",
					"6bf87553bf11f81443b5b0be81915284.frag",
				],
				size: 1189,
				sha256:
					"47b5ba67126c1a3ff6aaccdf56a93fe8c01f2ef73254a3c659239056c4011003",
			},
		],
		layout: "flash",
		controller: {
			segments: [
				"AmazingFeature",
				"prefabs",
				"radioactive_shadow_AmazingFeature",
				"lua",
				"JumpPointSmoothing.lua",
			],
			size: 2241,
			sha256:
				"313a58c453231ced32cc440afa56a39715e64700b830f580ca041f16714757da",
		},
	},
	{
		family: "portrait-effect",
		kind: "portrait-echo-trail",
		effectId: "7399497360776105256",
		name: "放射幻影",
		resourceId: "7090459145081459207",
		packageHash: "23a22325ceee6e06b7f258b6b1f0df64",
		category: "39539",
		vip: true,
		defaultDurationMs: 3000,
		requiresMatte: true,
		slider: "effects_adjust_blur",
		defaultValue: 1,
		secondarySlider: "effects_adjust_range",
		secondaryDefault: 1,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 0.8,
			},
			{
				key: "effects_adjust_size",
				defaultValue: 0.8,
			},
			{
				key: "effects_adjust_speed",
				defaultValue: 0.33,
			},
		],
		script: {
			segments: [
				"AmazingFeature",
				"prefabs",
				"radioactive_shadow_AmazingFeature",
				"lua",
				"SeekModeScript.lua",
			],
			size: 15583,
			sha256:
				"80c3ccfb8c9459551f01e0d5cdc2c5e3ef618774a51c6af1ee0255a3edb8a115",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"radioactive_shadow_AmazingFeature",
					"effects",
					"matting",
					"matting.frag",
				],
				size: 355,
				sha256:
					"03605d0548669892c322e58c26d061901d2f25721688e2991a8240c416662454",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"radioactive_shadow_AmazingFeature",
					"effects",
					"movement",
					"movement.frag",
				],
				size: 728,
				sha256:
					"14e5c1e69f33dbe0d808afbc596c4817eb1768dd2fc9851c3b018d80d5a7f090",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"prePass.frag",
				],
				size: 385,
				sha256:
					"c6e8393af7ed1b26c92e272c5492cd8fd834818bc82d1e18b5cca6735fd73c44",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"pass.frag",
				],
				size: 195,
				sha256:
					"4aaac276da7f5bd9d3fbfc515f8bd02e371a68458349b196f535bba8a4da0dba",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"mixGrab.frag",
				],
				size: 1597,
				sha256:
					"0bdebf0451b432eaea5d29a823bafffb9f972f123459c33404442a8ca1340c74",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"blurPass0.frag",
				],
				size: 1523,
				sha256:
					"df25cf97e591a2d007a1e95cab766213f9a7eec9142eb58a832f1a2644efa73b",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"blurPass1.frag",
				],
				size: 1523,
				sha256:
					"9a474934c37e1dd11d0f97e6455f185e0a6e89aebb9be793c18fddf681d3f639",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"hot_spectrum_AmazingFeature",
					"xshader",
					"mixPass.frag",
				],
				size: 1723,
				sha256:
					"bbf06280f6578010bb6caae6fe98a8dd6d4dc26abe9ee29712abe81bdea5da48",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"radioactive_shadow_AmazingFeature",
					"effects",
					"final_pass",
					"final_pass.frag",
				],
				size: 1080,
				sha256:
					"2b96bf49985107f9026b09ff443c86f0eb43c9582925a3fd6b3352fe7c4ef2a2",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"radioactive_shadow_AmazingFeature",
					"effects",
					"radialBlur",
					"radialBlur.frag",
				],
				size: 3336,
				sha256:
					"0ed8ffea5e5549a4d909073e3811041a829623495a455b1a7ad0145b31f84dc4",
			},
			{
				segments: [
					"AmazingFeature",
					"prefabs",
					"radioactive_shadow_AmazingFeature",
					"effects",
					"pass0",
					"pass0.frag",
				],
				size: 3897,
				sha256:
					"bb9b0f3880a7874ea5baa3ef7abb2d5aeab7a3fa1865b9867fab6406fd5f399a",
			},
		],
		layout: "radial",
		controller: {
			segments: [
				"AmazingFeature",
				"prefabs",
				"radioactive_shadow_AmazingFeature",
				"lua",
				"JumpPointSmoothing.lua",
			],
			size: 2241,
			sha256:
				"313a58c453231ced32cc440afa56a39715e64700b830f580ca041f16714757da",
		},
	},
] as const;
