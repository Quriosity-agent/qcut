// The iris stencil has its own crop even when the eyelids use the same mesh.
const classicEye = "vUv*vec2(2.,4.)-vec2(.5,1.75)";
export const makeupUv = {
	classic: {
		eyelids: classicEye,
		lips: "vUv*vec2(4.,8.)-vec2(1.5,1.8)",
		stencil: classicEye,
	},
	compact: {
		eyelids: "(vUv-vec2(.275,.44))/vec2(.45,.23)",
		lips: "(vUv-vec2(.385,.255))/vec2(.23,.115)",
		stencil: "(vUv-vec2(.271,.439))/vec2(.45,.23)",
	},
};
