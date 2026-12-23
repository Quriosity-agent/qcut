import type { IndependentGraphProfile } from "./graph-profiles.js";
const entries = [
	{
		"resourceId": "7268562944093408523",
		"version": "a998156361d818974a88bb717df23cd5",
		"title": "徕卡I",
		"controlHash":
			"837f82103a358cbc6ca2bad81ac1e9ebee0e9f2867f01bae8a62a01b7014cef2",
		"assetHash":
			"d12cfa7814dd38383d9161ca4832c49e421815ee7a978cd7f710cc4d88f3a253",
		"cornerStages": 11,
	},
	{
		resourceId: "7322665617373351231",
		version: "2be839453c75be508b4f8bd024726cd9",
		title: "繁花璀璨",
		assetHash:
			"71096294aa63852fc22da109329dacec5520daf6c7d77b2dcc85b496a743337f",
		controlHash:
			"d212faeec14af1061b71cfe755d6530e3408d985eab6d6bbc8887303ff653869",
		cornerStages: 3,
	},
	{
		resourceId: "7408496787398446362",
		version: "380f0a1ee493cdf459624e40d6db90ae",
		title: "黑暗神话",
		assetHash:
			"88ff654868168d7fb58b203936eaf028e7fac57696d039e6bfcbd1f35b3a07eb",
		controlHash:
			"a1f5f127d805ef9d6b2967388d1b84b788ff0da96c80fa01310127a395bbc7d1",
		cornerStages: 9,
	},
	{
		resourceId: "7268563047776587020",
		version: "d1819590bab6e359ca4d36e5b5216542",
		title: "徕卡II",
		assetHash:
			"849020440a15070181edff95fe46f1cd7cbf01de3066c3c066b34aa2291f8f04",
		controlHash:
			"a4bace3cfa9839120ebf721b780214031d61d096ddee31efd329fe7277453d09",
		cornerStages: 11,
	},
	{
		resourceId: "7291560741885480250",
		version: "b4de668ffebced7486a9db3af90b9dde",
		title: "哈苏II",
		assetHash:
			"6571067235142c2a955d88e098a970fe6f1015ab6db5290d31368f938531b51b",
		controlHash:
			"1323baba268bf934a95ccab0119d4c052b77176a38eb70ff4cce2664e1eaa933",
		cornerStages: 11,
	},
	{
		resourceId: "7291596720956329266",
		version: "0b5d6d7e5e51263c63f2f8e32010676c",
		title: "哈苏I",
		assetHash:
			"1f56d5e8562a0e9097562f5f91dff4fa9d36f227efac32814ef70c0188591b81",
		controlHash:
			"0cd5a6712b854f3f4897f451bb1aa4abd515eb0ec2ba90c3dab3822244b19b15",
		cornerStages: 11,
	},
	{
		resourceId: "7291595038688136474",
		version: "c5529f6dce81d4a132015f0e0f577614",
		title: "佳能G7X III",
		assetHash:
			"8d9ab572a70c93a7d7fd574ee78e907412e7e5fc5d9f4e8fca16404296dfd0f9",
		controlHash:
			"1d1033425d5b0748959ebbaf44ed699e986c18844b9f0b76a2698d6f176f84c9",
		cornerStages: 3,
	},
	{
		resourceId: "7320428711487098153",
		version: "54fcd82f212e40df18ac882bd748f59c",
		title: "聚焦",
		assetHash:
			"9ceb5b79baec8f002a3b0f5695ed8b33fb153de07e58afdae9bdafb7615ea113",
		controlHash:
			"7ae19df1a2942dfad4be069f369f86f3187090de3a9fe251dc218d18437c346a",
		cornerStages: 11,
	},
	{
		resourceId: "7322666518536359204",
		version: "67fc42c9c14ceaa9227bbaddf2605369",
		title: "繁花似锦",
		assetHash:
			"de115329ef7033df3f4324c44df06e0d2d88842b26e3618923cca08fa9f90a39",
		controlHash:
			"492863606e3bc832c4c810163297cb8a02656c33c4e42b1c7770de3b4a9feac7",
		cornerStages: 3,
	},
	{
		"resourceId": "7332345211621887251",
		"title": "美好瞬间",
		"version": "ac859f987ae8cae0a86dcaaaa4fa4f3e",
		"controlHash":
			"c089726744e39dd86ccbc70e76934ff2cd2e850a2a974d44129a58976a1338c3",
		"assetHash":
			"5783993de7b9cfa942ece9bf8d058f5e8bb955d02288bc836cfc8083d11c10e2",
		"cornerStages": 15,
	},
	{
		"resourceId": "7337928347118275890",
		"title": "哥谭",
		"version": "4659abe4cea12d892793145dfd9f69af",
		"controlHash":
			"a61d411972ba03a93b5d0eee5f83302067fd3e5e8beecac8b54949005472cf6e",
		"assetHash":
			"212c8371d40fca0d01ca27135beb623cd512b8f3eea38c2b071c594cbd107856",
		"cornerStages": 15,
	},
	{
		"resourceId": "7361792068475325735",
		"title": "奥林巴斯",
		"version": "3db90437187dd911b234766ef7297fe9",
		"controlHash":
			"c7ca54b5890277e85e56255e28d707f6eb082c03cfd8ea34480501a5fea67328",
		"assetHash":
			"a09b5f90b38fa60ddb05d4b7c8dbd7a0acc7d76269631505e48d0caaa1f6b3b9",
		"cornerStages": 15,
	},
	{
		"resourceId": "7337929426493132058",
		"title": "蓝橙II",
		"version": "c9f73f65f35128927a9bae8c4a2aabaa",
		"controlHash":
			"7df0a92b1ac301ff8b61474433bbd49e03c2ce2a7ffcd4e0d11fc969ca341726",
		"assetHash":
			"3bdcda224044913920638cbf751ff38bf9cdb6d6e85c8c6816ae65fde3930357",
		"cornerStages": 15,
	},
	{
		"resourceId": "7337932621046910262",
		"title": "青黄II",
		"version": "bb2a23af24bf674bec0df9c9cc3b6aee",
		"controlHash":
			"b83d02f7bca32659822183b974d27407a18b14813308226a1d1baaa4a24828fb",
		"assetHash":
			"6d2a3dfa82017a62025496990835e7edc42141713d6e154aa8dc4b72e5c8154c",
		"cornerStages": 15,
	},
	{
		resourceId: "7332480052392774975",
		version: "93e12bc48948045baa2febd65fcc5f07",
		title: "FXN",
		assetHash:
			"f3a0eb6c5ace4a6fdba0860c6293038847869274efb541e067cc330a00fd9e0c",
		controlHash:
			"af4ad901094acd0939af00dab1025544846e47710c2cd123f3b83d9656fd43d5",
		cornerStages: 27,
	},
	{
		resourceId: "7361791960652238143",
		version: "8e49dcb5a0f26c818bfc31b1eb716a86",
		title: "过期电影卷",
		assetHash:
			"672231dfec19b2d01853347d70fcd95dfcad9714f6c71bbaf811bf20c3ce067e",
		controlHash:
			"6cc9486d1a3db16cead2baf314dd24be5bd107c597d18c9e6b27e3ff520619c1",
		cornerStages: 27,
	},
] as const;
export const DUAL_CORNER_PROFILES: readonly IndependentGraphProfile[] =
	entries.map(({ cornerStages, ...identity }) => ({
		...identity,
		kind: "skin-dual-lut",
		alphaWeighted: false,
		corner: 0.5,
		dualLut: {
			format: "tiled",
			backgroundPath:
				cornerStages === 15 ? "image/filter_bg.png" : "image/lut0.png",
			skinPath:
				cornerStages === 15 ? "image/filter_skin.png" : "image/lut1.png",
			backgroundStrength: 1,
			skinStrength: 1,
			clampAlpha: false,
			cornerStages,
		},
	}));
