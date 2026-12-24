export const SEEK_FLIP_PRESETS = [
	{
		"family": "seek",
		"kind": "flip-zoom",
		"effectId": "7399493694212082944",
		"name": "翻转变焦",
		"resourceId": "7299377095107416585",
		"packageHash": "c3c96cdd3571b78d08f4fbb7e17263f6",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.35,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.45,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.7,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/824b9b85ce6d9ad253967fd926668528/shaderGLES/249f9e25508121549eef28f21805e151.frag",
			"size": 342,
			"sha256":
				"04bc23a112e6b9e5580cf4e29c5d9f73cf03753bab3ccf00f44c83936c284db7",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/6f46679932d46f4eeb2bd4fd85c3c8ad/shaderGLES/86750f3ff2ae34388f25ec414a64232e.frag",
				"size": 852,
				"sha256":
					"e56f68f11e7b3786a3b70a6029435ba12652c7c17193179ae2db810cc7faca0e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/90fc1a7030f382c057cfad79c015010a/shaderGLES/cef2c8f8d47efd8a03eff430c04d58df.frag",
				"size": 2319,
				"sha256":
					"28afa839182b0da901fa7566930825927f6b52d2867d96c9bcf0c09ab5ab16e2",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ec5fa42c6b389a1897f7185a5c20a618/shaderGLES/5e4fa5ec3f56a62da30e22b6d2f3021a.frag",
				"size": 1891,
				"sha256":
					"266c9b327ffcdc0792c23b1d313a28140ae376a794d0a83bda406e89b95b43a1",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4e9e9d973f8dd3416ad5c6762b197f8d/shaderGLES/d9793e32283ce17d5188234fefe9ed3d.frag",
				"size": 1101,
				"sha256":
					"ad64206c0370104a4e30d4b4623572f92f18d0d77ff76cfd9ed84d081ba3eadb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ac556a89d3608bdc32594ec1ecb55665/shaderGLES/c1bff010f0be814b438c5d3b156b1def.frag",
				"size": 1793,
				"sha256":
					"a51438f04523a07c1d4aec9352156831df4d1b4257bde60498368f0fd2494e5c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c2fed4387970d664db368fef2922e2eb/shaderGLES/e8897d1c87ca359d5e74f5fa0eb55f31.frag",
				"size": 1657,
				"sha256":
					"19c2f126d1be905db6a4c35046d5f2a450468628f1bb119d80adbe02c610f121",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f294edf69ea3e44858f8a01fd3860e5c/shaderGLES/6d1590541bcd98ebcac9935390f47b78.frag",
				"size": 1657,
				"sha256":
					"ea9a232c78cdcae5284a3d179ac5d0338abb679f6519a7be12b6f3d0d5fdfbbf",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/1b30f31a48694504a9f8910556199638/shaderGLES/3ae2998c78f01ccae1fe4ffbc65dae97.frag",
				"size": 1885,
				"sha256":
					"5e2f42ec2d310b298461e1fd5f0c56ae47125ae256896b4797e375127afcee52",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/824b9b85ce6d9ad253967fd926668528/shaderGLES/249f9e25508121549eef28f21805e151.vert",
				"size": 828,
				"sha256":
					"aec8a00380e367fc4a4ac205a01f07e233975f60c25549462d9395e90e24f04d",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 38366,
			"sha256":
				"f6415a2ce36e6410646e02d0c336fc78048891a684c9cf37aa45809c208ed8e5",
		},
	},
] as const;
