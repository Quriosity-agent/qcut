export const SEEK_LOW_CCD_PRESETS = [
	{
		family: "seek",
		kind: "low-ccd",
		effectId: "7399492922699205940",
		name: "低画质CCD",
		resourceId: "7195490395864699449",
		packageHash: "1eca62ca4aa366754232b2250015c607",
		category: "39264",
		vip: true,
		slider: "effects_adjust_texture",
		defaultValue: 0.35,
		secondarySlider: "effects_adjust_luminance",
		secondaryDefault: 0.8,
		extraControls: [
			{
				key: "effects_adjust_size",
				defaultValue: 0.05,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 0.6,
			},
			{
				key: "effects_adjust_background_animation",
				defaultValue: 1,
			},
		],
		fragment: {
			file: "AmazingFeature_filter1/xshader/pass0.frag",
			size: 1648,
			sha256:
				"9ad34cbc3657e4958c16685101e71b504fde9b85e6f30e3f63fdae7bd8f12665",
		},
		stages: [
			{
				file: "AmazingFeature_filter1/xshader/pass4.frag",
				size: 2285,
				sha256:
					"262a3ec64c5cc98ff5bbebd139843446f23f68bdfdb016f7109a557f1ac7a9ab",
			},
			{
				file: "AmazingFeature_filter1/xshader/pass5.frag",
				size: 11662,
				sha256:
					"813e2b037610f07e3048b4fc6860d964ff745c4c992f1111789582e96caebb06",
			},
			{
				file: "AmazingFeature_filter1/xshader/pass6.frag",
				size: 1036,
				sha256:
					"1d78103a2406c08258d3ca69ba6e7960f6a8fb7ac1c41aee2852de88defa7bbf",
			},
			{
				file: "AmazingFeature_filter2/xshader/interlaced.frag",
				size: 2910,
				sha256:
					"89d35a0fa571b50efd1bff94e6f9366cbe5f20c1031969eb3211cf5934717b6c",
			},
			{
				file: "AmazingFeature_filter1/xshader/pass6.vert",
				size: 222,
				sha256:
					"4c6f64bbb2cf790f578be309ae3d43fd1310c8afbde4c8eddb417dbb6cae7353",
			},
			{
				file: "AmazingFeature_filter2/xshader/noise.frag",
				size: 1613,
				sha256:
					"8ae3679db045086a8dc52020f747a08a2cbaf6eeb104316b5220bdd257d22999",
			},
			{
				file: "AmazingFeature_lowq/xshader/pass4.frag",
				size: 2266,
				sha256:
					"62f096eba6e5873911cf3e2598733ca81f76959597464e2abdb53d14fb37ac03",
			},
			{
				file: "AmazingFeature_lowq/xshader/pass5.frag",
				size: 6942,
				sha256:
					"593e711744574e0e5104e8fb875d47a803ee6558c63a20cc683972e86238eeb1",
			},
			{
				file: "AmazingFeature_lowq/xshader/pass5.vert",
				size: 823,
				sha256:
					"db02be276ad599db201f51264c1d3c4e28272fe4c36dc7769813dd3fbd10157e",
			},
			{
				file: "AmazingFeature_lowq/xshader/pass7.frag",
				size: 1633,
				sha256:
					"466a24162a6993177beaf1fdf9cd9bf710397dfa6b546642a8ccb7308f58e22a",
			},
			{
				file: "filter/xshader/pass6.frag",
				size: 1397,
				sha256:
					"b22973496af08278b9daca2df02da662e34a34ccc4da38530dbbdfd224f72665",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/findEdge.frag",
				size: 1450,
				sha256:
					"4ae774469da0cbc97d20054cb3c86698623934b02e907150364336524c6f31de",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/gaussBlur.frag",
				size: 707,
				sha256:
					"26b78d8f54b274d6e2f73aa46bc709ac2211aad0c1e0ac88092616101ad2ad67",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/merge.frag",
				size: 1127,
				sha256:
					"e3eb53011bd3b56c654c563a9b50562ca10073acde5111e0730c548400efd66c",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/ortonEffectC.frag",
				size: 2836,
				sha256:
					"74ac6ad7790945fd8592e7094f1f99f93169334f0053faa97c912e757ce72883",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/findEdge.vert",
				size: 843,
				sha256:
					"dbe2b21a92aba7e35dceb5c1dffe4ff19c3ae887c593d783824869460dd22cac",
			},
			{
				file: "hebao/prefabs/ccd_ccd/xshader/gaussBlur.vert",
				size: 1075,
				sha256:
					"0496ea8d1bf0fc931c55edfdd8b1865ef88ca82a654bf35da71f38dc7a1bd89f",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/getHighLight.frag",
				size: 1723,
				sha256:
					"d44b4e3e2f068f2226fe35b214f0bba14f44791d593a23ddcb7e425c485fc06d",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/gaussX.frag",
				size: 1338,
				sha256:
					"3d68b5f7ea197a5dbc21e06cf073204d703f27b5c262fefc347d0f35c141e022",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/gaussY.frag",
				size: 1355,
				sha256:
					"d77e877d1f2d762106adea6d2fbfef58730731f2910ac23bcbf203654907e092",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/blurVec.frag",
				size: 4841,
				sha256:
					"6eca617f4d65f16a80fa4a8f5574d9a01e38059d81a3d66ab000c07acacac686",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/blurVec2.frag",
				size: 1840,
				sha256:
					"1524c6f738a5b312ac36d69e41c1b3b8f440d2ace74b3dbf14678dabf2271e57",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/pass2.frag",
				size: 2369,
				sha256:
					"43ec84abc41ba6bcc1405e2bacb43b5de279f68122f617cb574d5caa544ebb8b",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/gaussX2.frag",
				size: 1168,
				sha256:
					"72172ce5c8a5711ed75e7a9d0faec692c900737abb54401e62a71bf55c205be7",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/gaussY2.frag",
				size: 1168,
				sha256:
					"f5846f22766b20a20c74e129785fad92db7919f00a03f0753bb6d43850c96523",
			},
			{
				file: "hebao/prefabs/amaz_AmazingFeature/xshader/LastPass.frag",
				size: 3283,
				sha256:
					"c579bcbc23bcd79837bb65ba9348e9f04cb080c2b410c12ca490fa75f13c5d2f",
			},
			{
				file: "AmazingFeature_frame/xshader/blend.frag",
				size: 988,
				sha256:
					"ed557e0ac6ad4fa41ee6c71f612aecf9edc32a0739bb5545b50cc55a4f6c2a2b",
			},
		],
		textures: [
			{
				name: "low_pixel_new.png",
				file: "AmazingFeature_filter1/image/low_pixel_new.png",
				size: 10998,
				sha256:
					"c560db0f37a5b55e1fd6d28e87796faef6f99048a340882e8eea6bc6e3ec8577",
				width: 250,
				height: 250,
			},
			{
				name: "warmSunshine.png",
				file: "AmazingFeature_filter1/image/warmSunshine.png",
				size: 2095,
				sha256:
					"c7e00507981bc06c2dded864c622fbadaae8e189cb64055c08606f2ce0cc4771",
				width: 512,
				height: 512,
			},
			{
				name: "filter.png",
				file: "filter/image/filter.png",
				size: 304387,
				sha256:
					"c804eaa7bf7d691af88b386885cbe55f23ee1fd3e65c85f75a0e305363ef8fea",
				width: 512,
				height: 512,
			},
		],
		streams: [
			{
				fps: 16,
				paletteAlpha: true,
				strips: [
					{
						directory: "AmazingFeature_lowq/seq/huangbian",
						prefix: "huangbian_",
						frames: 10,
						startIndex: 1,
						digits: 1,
						size: 1232936,
						sha256:
							"42167f2023ce5d0e812c6133af2d7b648bba4b81442c9069148a5232d9abdc65",
						width: 500,
						height: 281,
					},
				],
			},
			{
				fps: 1,
				paletteAlpha: true,
				strips: [
					{
						directory: "AmazingFeature_frame/seq/frame",
						prefix: "frame_",
						frames: 1,
						startIndex: 2,
						digits: 2,
						size: 12740,
						sha256:
							"c0ddbb76642808c57dc2ba9647847d70586b6509ad81dd74d9fa04e1ae0d930a",
						width: 720,
						height: 720,
					},
					{
						directory: "AmazingFeature_frame/seq/frame",
						prefix: "frame_",
						frames: 1,
						startIndex: 1,
						digits: 2,
						size: 14403,
						sha256:
							"2c188c5cc9c249a0f4376c850380cf595ce2871b281ad4c0560c8e0fdb69ccf5",
						width: 720,
						height: 960,
					},
					{
						directory: "AmazingFeature_frame/seq/frame",
						prefix: "frame_",
						frames: 1,
						startIndex: 3,
						digits: 2,
						size: 13056,
						sha256:
							"a013867b20a2e2503b878177ca567fd2b731c750db590dc818614ea8426c9e16",
						width: 960,
						height: 720,
					},
					{
						directory: "AmazingFeature_frame/seq/frame",
						prefix: "frame_",
						frames: 1,
						startIndex: 0,
						digits: 2,
						size: 13653,
						sha256:
							"0398d6827711e32d2a16e2c7f7187b8b8111feca393b76f2b3cb93aa6f7e08cf",
						width: 720,
						height: 1280,
					},
					{
						directory: "AmazingFeature_frame/seq/frame",
						prefix: "frame_",
						frames: 1,
						startIndex: 4,
						digits: 2,
						size: 13853,
						sha256:
							"988e9f5939f5e97d02972bfcf9e626885d98a501ee6265381d9e2b93ce4e7e0b",
						width: 1280,
						height: 720,
					},
				],
			},
		],
	},
] as const;
