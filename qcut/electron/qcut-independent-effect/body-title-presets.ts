export const BODY_TITLES = [
	{
		"family": "portrait-effect",
		"kind": "body-title",
		"effectId": "7399497620072271144",
		"name": "crash！",
		"resourceId": "6999887184018805285",
		"packageHash": "f68e4fdbf33992f62a7ebaa29a3daa68",
		"category": "34204",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 11240,
			"sha256":
				"73f8f2dc0434f05ccf8313ce33cdd8d8511edd6cdefaa7c3528c46b51251da7b",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9d367d1632808ed7e9d91e40accc0412",
					"shaderGLES",
					"16e5b94efbc41b29b4017d5d08561bf5.frag",
				],
				"size": 2959,
				"sha256":
					"63bb230772d325057a798891ef6d16bf743870fec777615ded044720a29f3113",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"091af992860a3b81fa540708a328b50f",
					"shaderGLES",
					"db3f7ff27094201b66ab30e81d3b9061.frag",
				],
				"size": 3969,
				"sha256":
					"b982efbc5a04d3fca895745d0a936191e8e824a6b91146ae870aa745ad2fee6e",
			},
		],
		"layout": "crash",
		"streams": [
			{
				"fps": 16,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/1-zi",
						"prefix": "1-zi_",
						"digits": 5,
						"startIndex": 0,
						"width": 400,
						"height": 400,
						"frames": 18,
						"sha256":
							"d00184e5d6a3e13ae78b8e5a434d3204056d84164be45a11881d8da2f815a422",
						"size": 218524,
					},
				],
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "body-title",
		"effectId": "7399499201958153472",
		"name": "舞者",
		"resourceId": "6978809631678140935",
		"packageHash": "ccc412267a86e075ee5e7520a013e323",
		"category": "34204",
		"vip": false,
		"defaultDurationMs": 5000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 46258,
			"sha256":
				"e47ff37531a5482b9ff3707a842bd3e62c10835fa8e03f801ac03b2d7e670d59",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1e878f02edffea3b4ada3dcccba02a81",
					"shaderGLES",
					"1b949dad146711df36258e600ed9c420.frag",
				],
				"size": 1029,
				"sha256":
					"d0ae7496cf80ea16824b08e1f8a1c7c3abeb90e63e561b1ebc25610007b54b9b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bf7a46d297030f8cf9101f7fe91ed627",
					"shaderGLES",
					"9bc823b6fb86898ece41b77edeebbf85.frag",
				],
				"size": 3975,
				"sha256":
					"bb2a666a45529e73671591741cccd96bc943be98f2f281d7b4a6f5ca09d5f9a2",
			},
		],
		"layout": "dance",
		"streams": [
			{
				"fps": 24,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/3-zi",
						"prefix": "3-zi_",
						"digits": 5,
						"startIndex": 0,
						"width": 500,
						"height": 500,
						"frames": 41,
						"sha256":
							"06fe0cce8096db1cca0fb159bc3c5010d7495aa48b36dae08fe56c40cd234afc",
						"size": 1005286,
					},
				],
			},
		],
	},
] as const;
