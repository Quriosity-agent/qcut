// Flip only the lookup, after the tap offset. Reflecting vUv first changes the rounded bilinear weights.
export function topDownSampler({
	source,
	sampler,
	before = "void main()",
}: {
	before?: string;
	source: string;
	sampler:
		| "u_seqTexture"
		| "u_blurMidTexture"
		| "u_inputTexture"
		| "u_mask_wb"
		| "u_albedo";
}) {
	const lookup = new RegExp("texture2D\\(\\s*" + sampler + "\\s*,", "g");
	if (!source.includes(before) || !lookup.test(source))
		throw new Error("Missing top-down sampler " + sampler);
	return source.replaceAll(lookup, "sampleUpper(").replace(
		before,
		`vec4 sampleUpper(vec2 p){return texture(${sampler},vec2(p.x,1.-p.y));}
${before}`
	);
}
