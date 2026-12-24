export const SEEK_MONTAGE_PRESETS = [
	{
		"family": "seek",
		"kind": "rewind-grab",
		"effectId": "7399494593487572259",
		"name": "倒带",
		"resourceId": "7358381380687893027",
		"packageHash": "4ce845ec67f89f305f3ecf2877eefa15",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/659463fa8d09a55506c6482bdd5dd499/shaderGLES/45ee68c9b88ae9296c5c7c8e7980873d.frag",
			"size": 136,
			"sha256":
				"d5f1e5926c86eca25d83b118fdffc9f31bee273d07fa99bda2f1336f5cd74088",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/18073248a32932df151b5fbe52d92c52/shaderGLES/aa82cf1f56db7d364b30ed7c2cadf298.frag",
				"size": 686,
				"sha256":
					"ff6ada0bddb6b1459deb0ce57b3003ddccdeea2bdfc888f26f91fd96383256aa",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/89f2b87db73e12b5a5da6d619eb99b80/shaderGLES/b922c44979c8d9838c5e82b3e4466566.frag",
				"size": 260,
				"sha256":
					"9ca60414209f7db0fbe4900ce82bfebed5fb25a4dbb8463c56c66f76e6d5baed",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 27629,
			"sha256":
				"c621193f82f391c20a813b79cc9c2891e525c301a924a21b1e8aa838881ff2e8",
		},
	},
	{
		"family": "seek",
		"kind": "memory-zoom",
		"effectId": "7584365457092676902",
		"name": "虚镜回忆",
		"resourceId": "7584365457092676902",
		"packageHash": "609f3e8ff51eed8505d2861df41cf2a9",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiRadialBlur/xshader/shaderLib/shaderGLES/078b41396c1521b926ec401d755e6e20.frag",
			"size": 5483,
			"sha256":
				"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/xshader/shaderLib/shaderGLES/ab5bdd9cd1279645ba6a31dbf0e56f83.frag",
				"size": 2402,
				"sha256":
					"9599b6e19abf079d903e96f3369b984412222305de3aada6ad47a415fb772b15",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 3857,
			"sha256":
				"8a8d54c8dd95e8231b02bbdc904ee2a3562fe397b562073a3e7a9170fa0b2331",
		},
	},
	{
		"family": "seek",
		"kind": "freeze-flash",
		"effectId": "7399492596520799523",
		"name": "定格闪烁",
		"resourceId": "6998099471565328926",
		"packageHash": "ff3619d731a2f6559679bc05d9d37b2b",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.8,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/9f1979446815d78196a3c5b50b914e65/shaderGLES/65d6456a82a486aac38ea4082db3b90e.frag",
			"size": 1336,
			"sha256":
				"991f82cbd5cf0742cd0e99a911b84b363144794c64f67cc9d952cea2f6616af3",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/8d9e2ef630d410e739e2c89997f8e796/shaderGLES/38143b8030f766aaeba04619e8349da4.frag",
				"size": 1641,
				"sha256":
					"9e9872a216a4ed3f5c05940887806ac64994c8b36441655a73a8a503938265b9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/1b7c08c226362bde5e41f785c4f31559/shaderGLES/3829da85798351ef5cba5f5226f8b2ff.frag",
				"size": 1626,
				"sha256":
					"effbd2b78a25de3a417162ea55c7a1b4f7f68807ec9f1a40aa0bdaab1a31f5f9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/171a0b3de4e52a1e4726c3b25b28604a/shaderGLES/de746ae7290585d88273fa749bb2b8b3.frag",
				"size": 908,
				"sha256":
					"e953b917be14c3a50c0fb8430f4f68d00864bddf5a3f23646cc55d5beeb180d0",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/72a2420976a52ef72f17e1b31bd9be3d/shaderGLES/60d04191723fbc48226681672192f707.frag",
				"size": 954,
				"sha256":
					"81d8ead95d7dae7b1bc4b6d569facf38ef29e949b80eb657144a11f14de07b15",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 329998,
				"sha256":
					"036330a970c7a032b0dfc8d9f7b01e98a6cd4a2442834f56dcc305a3c54bb9f3",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 6475,
			"sha256":
				"8b3613eba43c8be01f8cce3588eb4c758296395839c1c633409686abababc53a",
		},
	},
	{
		"family": "seek",
		"kind": "fish-eye-iv",
		"effectId": "7399495021008899328",
		"name": "鱼眼 IV",
		"resourceId": "7091597643553444359",
		"packageHash": "fa31fdf08a8d8d57e49fb4d4f3008c02",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.35,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.55,
			},
		],
		"fragment": {
			"file":
				"yuyan/Library/ShaderData/58fa3e62bc989758cc838b7e5a79852d/shaderGLES/9e729d780e7a0f5156675def3ebce518.frag",
			"size": 1613,
			"sha256":
				"17fe80132222b77148a4797e61dbb5c61434adc223dffe0a783faab12cf41efe",
		},
		"stages": [
			{
				"file":
					"yuyan/Library/ShaderData/ac4712b6618b0bd382caf71b9859a696/shaderGLES/efe00ac98a33f63e7af8f43c63e64989.frag",
				"size": 843,
				"sha256":
					"ea50d9f8512bc521c9ec74f76a3e5f972755127be7532236358fb1489794c00e",
			},
			{
				"file":
					"yuyan/Library/ShaderData/939e32c1f0a05c957a4b1604edd132d1/shaderGLES/4094c13d3f233cce249b6dc2f6609347.frag",
				"size": 1263,
				"sha256":
					"5222a7a53c24f02062e69fe90ebaec9c15474969616f9999b1a3195898464744",
			},
			{
				"file":
					"yuyan/Library/ShaderData/cc70048c1bbc5198a48fc6d2af1d74dc/shaderGLES/0409c7d9fdad7733c1685db2d9e71b92.frag",
				"size": 2312,
				"sha256":
					"fce824b67298605dc1e5d6c8a8d6ec5d2a3f08a720f159619fd727c38f1145bf",
			},
			{
				"file":
					"yuyan/Library/ShaderData/0610809cbd4cce22ded06ba2892bcaf9/shaderGLES/cccf037e5e669fc07c198005ffdc1267.frag",
				"size": 2201,
				"sha256":
					"32219b09ea5ce9314f05fef84b259620ebca9ca3576c2e8addeb7d48285dae12",
			},
			{
				"file":
					"yuyan/Library/ShaderData/c6a6338a37490c7bd030c0f86493a1ba/shaderGLES/713165a3dd7265819f940b0517d40a7e.frag",
				"size": 1859,
				"sha256":
					"6a2859bc9613ba464bf2be538aca82ac21ba6b0109960d9003a00ac351935f38",
			},
			{
				"file":
					"yuyan/Library/ShaderData/e3cc853dfdc578a443367f74100561d8/shaderGLES/5c9fe4d484bd4de00bd9acfc5d52bc5b.frag",
				"size": 1797,
				"sha256":
					"57de933939a9db58349b39d83eda2f0a7ac0182884f94afe60062809c441d3a8",
			},
			{
				"file":
					"yuyan/Library/ShaderData/0962a6cc65a535c5d1ca6ca12e07aa5c/shaderGLES/632fdbebd1d5e94868e1afc6252b473a.frag",
				"size": 2287,
				"sha256":
					"1d2e8a48847f664ed6d75778df2f3dc070c4abef0e8f97925d27e60fcd849718",
			},
			{
				"file":
					"yuyan/Library/ShaderData/f65976b1970ab3f3e0592655f438b073/shaderGLES/40c4b541180657661677ef3039c60dad.frag",
				"size": 2308,
				"sha256":
					"06fe8de7e4b39b29ce124bf5cdc2b92165da16443b915e1da79886e3ee0525f7",
			},
			{
				"file":
					"yuyan/Library/ShaderData/2252aef4d5570136067f2b964a1646d6/shaderGLES/22f7cb1d4aa19170d4d799de6b581d41.frag",
				"size": 1887,
				"sha256":
					"e4ca579a11eb9d9e5286bb532f9a5071e2c3fbd5534316c04b881cd2f05cac37",
			},
			{
				"file":
					"yuyan/Library/ShaderData/4c10024a1e0e2e85b25a1b081d52b045/shaderGLES/28a3773ee36a2641ae567c40d16f0639.frag",
				"size": 1837,
				"sha256":
					"d3343c7299b6387a54645b6b238fc57b924b01bbd4ecb4bf783c1d8ca19c7558",
			},
			{
				"file":
					"yuyan/Library/ShaderData/2d2b2ca2b20c43c5406dde3fbabf5323/shaderGLES/f5377bdab433d4a5cc32f76755ebe7a6.frag",
				"size": 2123,
				"sha256":
					"43223cd5dbec7c02e632663d900d4e15d3790ce8d556f57b95b339e5207351f0",
			},
			{
				"file":
					"yuyan/Library/ShaderData/7ad4f4eaf1a78ceb47025032520d6074/shaderGLES/75b5af09a3633d851f4e5c91b5a03bf3.frag",
				"size": 2112,
				"sha256":
					"b5a31d88796cee5b639c5d9bca8a442b98d1158da618aa75eebe82388198b173",
			},
			{
				"file":
					"yuyan/Library/ShaderData/64c6463ace15ed6c35ee398542ea185c/shaderGLES/32b0bfb4fe5f8387a3bb18e843333823.frag",
				"size": 2260,
				"sha256":
					"25f9a38312f4e762c76433ed5346658ff693bcc183df6f8a767e7e74bb21eccc",
			},
			{
				"file":
					"yuyan/Library/ShaderData/2450dcb7a77df2ea5edcb8f03145629c/shaderGLES/e3ef213eb372b05336e7672fc569d565.frag",
				"size": 1505,
				"sha256":
					"5df0b04e956312da340cfa0971dfa4685174d3d84f1237c6b8d64f34c7e9f4cd",
			},
			{
				"file":
					"yuyan/Library/ShaderData/58fa3e62bc989758cc838b7e5a79852d/shaderGLES/9e729d780e7a0f5156675def3ebce518.vert",
				"size": 979,
				"sha256":
					"7de8ec804eaee1efed93c210e80953f87ba8aa19e5c6fc1fb5abe68874cfc84e",
			},
			{
				"file":
					"yuyan/Library/ShaderData/ac4712b6618b0bd382caf71b9859a696/shaderGLES/efe00ac98a33f63e7af8f43c63e64989.vert",
				"size": 1211,
				"sha256":
					"29d32835f3287dbdf69c96d2970f30fbf7a404b84088150b82deb08ce523341f",
			},
			{
				"file":
					"yuyan/Library/ShaderData/64c6463ace15ed6c35ee398542ea185c/shaderGLES/32b0bfb4fe5f8387a3bb18e843333823.vert",
				"size": 1226,
				"sha256":
					"de966ada732ebda091fcb256351f548b0d83c39549642fb28d0476077f7f1695",
			},
		],
		"textures": [
			{
				"name": "newfilter.png",
				"file": "yuyan/prefabs/fish_eye_yuyan/image/newfilter.png",
				"size": 246237,
				"sha256":
					"b1f3393ea259f2a21679eacb2bd0dc6abb6e7d4b1db2fc6cf5e11ee38c9bb93b",
				"width": 512,
				"height": 512,
			},
			{
				"name": "sucaiAll.png",
				"file": "yuyan/prefabs/fish_eye_yuyan/image/sucaiAll.png",
				"size": 286174,
				"sha256":
					"b81842b3c158cc037deb916d01483a5ca81265f7d95137bd262cf55034678f38",
				"width": 720,
				"height": 720,
			},
			{
				"name": "maskAll.png",
				"file": "yuyan/prefabs/fish_eye_yuyan/image/maskAll.png",
				"size": 753049,
				"sha256":
					"83cb25b004d2c249128ac25af1baa8e4a23d65642fb74e0aa424c72df3ed1226",
				"width": 1024,
				"height": 1024,
			},
		],
		"animation": {
			"file": "yuyan/prefabs/fish_eye_yuyan/lua/SeekModeScript.lua",
			"size": 6413,
			"sha256":
				"94a2dfad74ee4599a4d6fe1e93fbd2b2a7a3b610e494cb33a415b34027389e33",
		},
	},
	{
		"family": "seek",
		"kind": "light-trails",
		"effectId": "7399493687115337012",
		"name": "拖影灯光",
		"resourceId": "7328017754584257075",
		"packageHash": "6c4a40125e95be8cf8061fa98b6c301a",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_number",
		"defaultValue": 0.6983000040054321,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.9,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3361999988555908,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/d75a89b5461ea9688ba8108aa536027d/shaderGLES/7869ad5eab23020263cdfaae07d9f8a2.frag",
			"size": 1301,
			"sha256":
				"5a69651ec5bb720d82539d5334b09d07a93f66e8416e1cb7afe65c2a3d434a38",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/bcf069258e9eb72b04afacb79767671a/shaderGLES/cda0f75a1efe73b88f799a718adaf9c5.frag",
				"size": 1006,
				"sha256":
					"e753717e4ee2bd5c19510996b49565c8fdc4d18ccb74c28fb64d44c4a83224cb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2b933273b2634055f079b80a1eb10e62/shaderGLES/4092a547e4f1cc6881ac59f6ed280aa9.frag",
				"size": 1023,
				"sha256":
					"5eabe5d081909cb1f4941e9542931056681048c39d7f2d8257d1a40df6a909db",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e6e3c947ae2294ad4156da6f427c4ca1/shaderGLES/0246199b36046445a37cf68d20fa5e2c.frag",
				"size": 4841,
				"sha256":
					"370b1b3400ed73ee55f49078925127ef42db5364fa09a4fcc145e9d73a3f067f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b444932f7474782572e6238257fb656f/shaderGLES/21b9ee7454a794a14d3b1f909156ad1e.frag",
				"size": 3692,
				"sha256":
					"d7891003f9ef808280cd17e8e6fc4eab19c7f0fe2c66112edf1ef5efe66d1529",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0c37ad13ff050545a47854d23727b9dc/shaderGLES/a71b7c7dd3b32173fa1fe8f3036cf420.frag",
				"size": 828,
				"sha256":
					"66e557d1fea612ad09e8fac088288d23dfe800d97f02bb21ac629104b79a9694",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 2473,
				"sha256":
					"df8d8fe92b4eafa7d212a7f9b90289adc4d961b27c0c0e14df97db949ff9909d",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter2.png",
				"file": "AmazingFeature/image/filter2.png",
				"size": 2595,
				"sha256":
					"21ac683ad2efc3942398fc8d9d1d759736ac323bde1936ed45b8f80526ecb74b",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/AEData.lua",
			"size": 16506,
			"sha256":
				"d7c21152f9c8eec6f11153690c353f941ed2c8932567a87471b54c0f60119938",
		},
	},
	{
		"family": "seek",
		"kind": "rain-drop-ii",
		"effectId": "7414307601850142004",
		"name": "雨滴2",
		"resourceId": "7411360993369920015",
		"packageHash": "84b0b2062380c2ced83fc3317d0826f5",
		"category": "7734",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_texture",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/b8aa3f44eeda89218c1910e516c25f81/shaderGLES/b10464f7accf619a1901b53670b919f9.frag",
			"size": 6881,
			"sha256":
				"a29ee6a07bb6be792c45ec59666e1e904c0ea5166b1c365d61a91e43d5516747",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/1aa2d913704cea2af56a8d769f076040/shaderGLES/278a6532c44a9ee2013a32a78c036a35.frag",
				"size": 6915,
				"sha256":
					"5ad530b5f09b4da03b13fd0b385ac629067f6bf1774b00cec559f10add2ea50e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5b485c3342a7a3291070711a0c81f835/shaderGLES/f450910ee0768750bfcf7d9fbc1a1096.frag",
				"size": 3267,
				"sha256":
					"65acee5a97b37cb2051f31d79fc50deebc4750b750fda89c7926d3f0feeb569d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7fc0169417451d1989f2edbffad9b2ab/shaderGLES/323af616e3c4cb50881dc4949a7f8767.frag",
				"size": 11963,
				"sha256":
					"5326fe31d7565ce02bf192fa6cafb761b5830ec5587dd2c7910cdfa804b6bfa6",
			},
		],
		"textures": [
			{
				"name": "Prints.png",
				"file": "AmazingFeature/image/Prints.png",
				"size": 833739,
				"sha256":
					"9456d868543489b9b6464db4637f119df3265305d32580b1d6a3737e30e33626",
				"width": 1100,
				"height": 1100,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 2877,
			"sha256":
				"914b40750767fa20beb7d91e1722b4e11f26ca2538cb38277b26a61bd27941fa",
		},
		"clips": [
			{
				"file": "AmazingFeature/mp4/mask.mp4",
				"size": 5359653,
				"sha256":
					"cc06f4509ee4a193a04679d02f7b8f97323332f75cff42ff7acafcfccdbf69d0",
				"frames": 240,
				"width": 1000,
				"height": 1000,
				"fps": 60,
			},
		],
	},
	{
		"family": "seek",
		"kind": "mosaic-zoom",
		"effectId": "7399492123600473379",
		"name": "马赛克变焦",
		"resourceId": "7158108258979287559",
		"packageHash": "66b57ad29fa3c6bf5e5db501435414d7",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.45,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file": "AmazingFeature/xshader/mosaic.frag",
			"size": 422,
			"sha256":
				"b3c1fab90a5f7e81f88e1f6c464050dacd1e65118700b38afebdbb38df2d27b2",
		},
		"stages": [
			{
				"file": "AmazingFeature/xshader/mosaic.vert",
				"size": 216,
				"sha256":
					"14a8977539c7153d0753c898f34def92d1e349875c9e4ce31a560a4c8b785f42",
			},
			{
				"file": "AmazingFeature/xshader/gs3.frag",
				"size": 553,
				"sha256":
					"30212b3542cf48fef1c88aa4c72f6044d0d6a007c74d2b894ecf8b4920a09a9e",
			},
			{
				"file": "AmazingFeature/xshader/gs3.vert",
				"size": 567,
				"sha256":
					"11fd61e665a1fcaa617b3ad38de11e9cbea3bdffd4fbf7ecfd2bf81fbc083c53",
			},
			{
				"file": "AmazingFeature/xshader/blend2.frag",
				"size": 6921,
				"sha256":
					"67a81d18372eb20d94ffb885e86bc569b531ea9281f3d428bd122f36f02e525f",
			},
			{
				"file": "AmazingFeature_blur/effects/blur/blur.frag",
				"size": 2025,
				"sha256":
					"218d0593a00b84227e7282461ef71ef562db3817b9cae6a6c9123af0ba6c58c1",
			},
			{
				"file": "AmazingFeature_blur/effects/CCCrossBlur/CCCrossBlur.frag",
				"size": 2930,
				"sha256":
					"25ba2ceb7b76d74ee63cd27a4c9a37d33ea7d974a15e4a921bc4942cd3144f36",
			},
			{
				"file": "AmazingFeature_blur/effects/Grey/Grey.frag",
				"size": 433,
				"sha256":
					"7124a8a856657063e0c70ae4e26e784288c7b3a9dd73c1f068257e898b63469d",
			},
			{
				"file": "AmazingFeature_blur/effects/Glow/Glow.frag",
				"size": 530,
				"sha256":
					"5db35ccc9e1d5077f9a225ba2448adc3fc050220e57c854424e70c0b680df289",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 4854,
			"sha256":
				"6f52eb0145b4da64af093ff580ac8eea83692a25e0041a34214a403c1ab387f2",
		},
	},
] as const;
