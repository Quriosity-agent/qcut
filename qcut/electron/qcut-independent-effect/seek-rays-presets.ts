export const SEEK_RAYS_PRESETS = [
	{
		"family": "seek",
		"kind": "particle-rays",
		"effectId": "7399496191924292864",
		"name": "粒子放射",
		"resourceId": "7217716815407878693",
		"packageHash": "310fd3202cc1ea1016068ab349411a87",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33333333333,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/f489c3026839ab476f2935338498b7a0/shaderGLES/d5d74a2fb793df6fc3ead9ab9a6e60a3.frag",
			"size": 294,
			"sha256":
				"d07d737376bbe38bd1489e5f98dda5e005d1f79c9d305e731801b110edc88cb3",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/358f6c23fb3e57554fcf92a9caccf41f/shaderGLES/2f254ba32a7802b3ac8f53f9095e68b1.frag",
				"size": 928,
				"sha256":
					"24a5e2c20a7c75ad66ee26dc1a0b51cd172505274681523c95376aa35e7780b2",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d32fe48f0c57086940d156f5778b1aef/shaderGLES/6a6fde8a26e569c40dac8339bc4f4783.frag",
				"size": 164,
				"sha256":
					"67aa2d786f0b16742029ed8fe49a99623c473847cee49e44bdb5c4b195b5f958",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/1ba032ab02849697dd8332259f31b29d/shaderGLES/a6722fb07c2a6ee8e8c72efd973a26ca.frag",
				"size": 1587,
				"sha256":
					"2fcb71c66d5dd25de1332c7b6cd84a5cabf611478686476d3283d9f620f13de8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f489c3026839ab476f2935338498b7a0/shaderGLES/d5d74a2fb793df6fc3ead9ab9a6e60a3.vert",
				"size": 742,
				"sha256":
					"77fe4e783fdef2e2e0566d7bacbeadfeb6035f82af489c2e4bc00601728ac92f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d32fe48f0c57086940d156f5778b1aef/shaderGLES/6a6fde8a26e569c40dac8339bc4f4783.vert",
				"size": 285,
				"sha256":
					"a8ad969f741d873e5f183532eb4439fce6c11c830d1ff6ddc9de6f1ec6550333",
			},
		],
		"textures": [],
	},
] as const;
