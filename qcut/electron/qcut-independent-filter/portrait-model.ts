const models = {
	portrait: {
		feature: "filter-scenes",
		name: "portrait-v15.onnx",
		bytes: 830131,
	},
	"portrait-video": {
		feature: "effect-matte",
		name: "model.onnx",
		bytes: 8355515,
	},
	"portrait-relight": {
		feature: "effect-portrait",
		name: "effect-relight-v1.onnx",
		bytes: 556767,
	},
	"portrait-v16": {
		feature: "effect-portrait",
		name: "portrait-v16.onnx",
		bytes: 516928,
	},
} as const;

export function portraitModel({ backend }: { backend: string }) {
	if (
		backend === "portrait-video" ||
		backend === "portrait-v16" ||
		backend === "portrait-relight"
	)
		return models[backend];
	return models.portrait;
}
