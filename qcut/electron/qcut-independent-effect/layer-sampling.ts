// Flip only the lookup, after the tap offset. Reflecting vUv first changes the rounded bilinear weights.
export function topDownSampler({
	source,
	sampler,
}: {
	source: string;
	sampler: "u_blurMidTexture" | "u_inputTexture" | "u_mask_wb" | "u_albedo";
}) {
	const main = "void main()";
	const lookup = new RegExp("texture2D\\(\\s*" + sampler + "\\s*,", "g");
	if (!source.includes(main) || !lookup.test(source))
		throw new Error("Missing top-down sampler " + sampler);
	return source.replaceAll(lookup, "sampleUpper(").replace(
		main,
		`vec4 sampleUpper(vec2 p){return texture(${sampler},vec2(p.x,1.-p.y));}
${main}`
	);
}
