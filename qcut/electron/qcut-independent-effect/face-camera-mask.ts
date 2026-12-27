// The geometry buffer is cleared to transparent. The material treats gaps
// between faces and the entire no-face frame as white.
export function protectFace({ source }: { source: string }) {
	const pattern = /texture2D\((maskTex|maskImageTexture),\s*(\w+)\)\.g/g;
	const body = source.replace(pattern, "qMask(texture2D($1,$2))");
	if (body === source) throw new Error("Missing camera coverage sampler.");
	return body.replace(
		"void main",
		"float qMask(vec4 m){return m.g+1.-m.a;}\nvoid main"
	);
}
