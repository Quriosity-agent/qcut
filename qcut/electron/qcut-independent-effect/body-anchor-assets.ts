const seekScript = [
	"cleanAvatar3D",
	"lua",
	"anim",
	"SeekModeScript.lua",
] as const;
const skeletonScript = [
	"cleanAvatar3D",
	"pass",
	"skeleton2DStencil",
	"lua",
	"SkeletonControlCenter.lua",
] as const;
const screenControl = {
	segments: skeletonScript,
	size: 6842,
	sha256: "da4e0d442325d599d08c30f6233f0bd484ec9515277d9d4d09b32fa9b2dc64db",
} as const;
const alphaControl = {
	segments: skeletonScript,
	size: 6719,
	sha256: "0c98cf96e3c16b7ba6edf3a3a5278056ab61f8738cdede868527e0fd8f5e06ce",
} as const;
function shader({
	id,
	name,
	file,
}: {
	id: string;
	name: string;
	file: { size: number; sha256: string };
}) {
	return {
		...file,
		segments: [
			"cleanAvatar3D",
			"Library",
			"ShaderData",
			id,
			"shaderGLES",
			name,
		],
	};
}
const wings = {
	size: 1415,
	sha256: "8136cef522367b637ea92b08d9f1a90f0e3870c2580d59f42483571dd59918b9",
};
const screen = {
	size: 977,
	sha256: "245c87f05dca73c1139fc77cdc6dc68c7b7ca971479d9e1b766f3133ddbbf0ca",
};
const silhouette = {
	size: 1373,
	sha256: "f16ac14ff245b8028e8904a13be90e73206861adcec375f4c8c8ebcf054ecfc8",
};
const halo = {
	size: 1366,
	sha256: "c2e403efe8e3aaca04fdc4f298d24b2b4f0622f8f75afd08aad1978bdadb7dc2",
};
const alpha = {
	size: 1539,
	sha256: "f9fdd5d6d2410fa9a676d9ea9a494de5fb7a7a9a18d4f451bc142c406a7cbaf2",
};
const heart = {
	size: 1434,
	sha256: "d23bb529a752a081c0445d9330580a4b74e0677e5706c08d7d18ab39975fdbad",
};
const heartScreen = {
	size: 1101,
	sha256: "2b1327df8e56ba6c95adde343e3a87e86d3e3ab24f9e3f4fc327ca6f88c81096",
};
const star = {
	size: 768,
	sha256: "84b93464fe1479f755bcd6af36b49710928e4136491ced871389891b140133c6",
};
export const BODY_MATERIALS = {
	butterfly: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9266,
			sha256:
				"451c383e503cf08acfd7576afa677a4b60ed880b86980a5a1554fa255445f4ee",
		},
		shaders: [
			shader({
				id: "fdd34bc277df90c5a189a52c53e7f0f0",
				name: "27578899f5f2abc8c31f06784a0622a0.frag",
				file: wings,
			}),
			shader({
				id: "2e32f0ccf9f06effeedf665f37a28888",
				name: "acd840c1796081f908e5367282e7ae09.frag",
				file: screen,
			}),
		],
	},
	angel: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9356,
			sha256:
				"239eb94c7a549a87e3fde4285a8454ca1e0bac71415ca04d2ece537bebf4c392",
		},
		shaders: [
			shader({
				id: "c79a930033b16579dbddd00cb54349f0",
				name: "ada6117ac34725155174f3c093ca03cc.frag",
				file: silhouette,
			}),
			shader({
				id: "b68a756f817240ca1ecd92e0eb761ade",
				name: "6dad2e806780d0c60be396bf9c017aff.frag",
				file: screen,
			}),
		],
	},
	spark: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9625,
			sha256:
				"9cd1d078e9f253f6febf99f6f2a3e39830f8f38d0cca910aae000b1804c2ae7b",
		},
		shaders: [
			shader({
				id: "4df0d9fe909b9e63a85e2cdb5c745f1f",
				name: "63d8133990b50bea9c2a03827949cfd8.frag",
				file: silhouette,
			}),
			shader({
				id: "9ec97772baceb1c1723bc614b30dbbfe",
				name: "63da4ab0cad4a6306ed456e1c32cdbfd.frag",
				file: screen,
			}),
		],
	},
	halo: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9515,
			sha256:
				"5d1d5554817257f35058f7be973d7bc22bbd5fcef8a10b61b9daa7029915d5c2",
		},
		shaders: [
			shader({
				id: "dc6f6ca9a892bd80bce382c8c6e71c74",
				name: "31d0484e2bafcfd08b2ceaefd3e0ac40.frag",
				file: halo,
			}),
			shader({
				id: "a5f3e4a49c5b101cdc9c97421ed6b5f0",
				name: "66e2b03098ae2ae26b55a584b6abb0bb.frag",
				file: screen,
			}),
		],
	},
	demon: {
		controller: alphaControl,
		script: {
			segments: seekScript,
			size: 5113,
			sha256:
				"8e7759a9f91a876c53619d47276ce97e26c1d9045b0f9eb875f71ca8c5b46649",
		},
		shaders: [
			shader({
				id: "06020d21b0dd0234834a4097bb31d01a",
				name: "c1c7fdda3adf971593441f228bd4e02d.frag",
				file: alpha,
			}),
		],
	},
	flame: {
		controller: alphaControl,
		script: {
			segments: seekScript,
			size: 5054,
			sha256:
				"0c78d99f2e5b390ba17e8412a1ad8bb951be17ac9798be394522acfd323c9666",
		},
		shaders: [
			shader({
				id: "263cc685430b4ecd07ca5396cf511c0a",
				name: "0b8828fc4e1594a5e1d1a75db6e1d861.frag",
				file: alpha,
			}),
		],
	},
	sun: {
		controller: alphaControl,
		script: {
			segments: seekScript,
			size: 5585,
			sha256:
				"a6a2d42afe31bfa98958342b011c6325fe7597654696b54397e43c5446d242ff",
		},
		shaders: [
			{
				segments: [
					"cleanAvatar3D",
					"xshader",
					"gles2_sprite2d_alpha_no_depth.frag",
				],
				size: 1539,
				"sha256":
					"f9fdd5d6d2410fa9a676d9ea9a494de5fb7a7a9a18d4f451bc142c406a7cbaf2",
			},
		],
	},
	blaze: {
		controller: alphaControl,
		script: {
			segments: seekScript,
			size: 5248,
			sha256:
				"b3d0f8e4935cd1ce506629a649888b38249f3585fbc2292a7b86282b4517e8e4",
		},
		shaders: [
			shader({
				id: "999550fdb3804d87bcad88a5f462bf23",
				name: "59653c3048a41c69836395495f5397ca.frag",
				file: alpha,
			}),
		],
	},
	heart: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9750,
			sha256:
				"1300de5aa23f5dd6ce8d599054679c540f3efdfb2ccc2e5513291615083d6c85",
		},
		shaders: [
			shader({
				id: "d6315b54929eff8135c51f13238ea86f",
				name: "2bfd206a7dfb2998d7265a25db0308d1.frag",
				file: heart,
			}),
			shader({
				id: "1a9d15e0fae9647b351fd0c4842f9e9b",
				name: "b148d2814f36a088c0407badee31487d.frag",
				file: heartScreen,
			}),
			shader({
				id: "ae7fc08c217d8b7d09f85a83addfd347",
				name: "4a7410e7b0cfb5d971328b59add84a7a.frag",
				file: star,
			}),
		],
	},
	totem: {
		controller: screenControl,
		script: {
			segments: seekScript,
			size: 9856,
			sha256:
				"24449f70e701d400d5cd890bd20b51cda792a2db7909a01b6e9e8225f028a7a1",
		},
		shaders: [
			{
				segments: [
					"cleanAvatar3D",
					"xshader",
					"gles2_sprite2d_alpha_no_depth.frag",
				],
				size: 1372,
				"sha256":
					"2ec3f824c197e040691eb2f9ad3a9e1338e2d545dd3109a4bcd68bd0fe7814c3",
			},
			{
				segments: ["cleanAvatar3D", "pass", "filter", "filter.frag"],
				size: 978,
				"sha256":
					"92b1d23e7b5a282765b081516b51d07a10fb050657b48339c10ad93f2222f5cf",
			},
			{
				segments: ["cleanAvatar3D", "xshader", "foreground.frag"],
				size: 10008,
				"sha256":
					"045d713656c668e3bd73913ae321d150402e653a682cbcc04f9713984eb92644",
			},
		],
	},
} as const;
