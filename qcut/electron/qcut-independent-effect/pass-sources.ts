// Only intern the program text. Per-pass uniforms, samplers and vertex
// layouts must remain independent even when the fragment code is identical.
export function sharePassSources({ material }: { material: object }) {
	if (!("passes" in material) || !Array.isArray(material.passes))
		return material;
	const sources = new Map<string, number>();
	const passes = material.passes.map((pass: unknown, index: number) => {
		if (
			!pass ||
			typeof pass !== "object" ||
			!("source" in pass) ||
			typeof pass.source !== "string"
		)
			return pass;
		const { source, ...config } = pass;
		const shared = sources.get(source);
		if (shared !== undefined) return { ...config, fragmentFrom: shared };
		sources.set(source, index);
		return pass;
	});
	return { ...material, passes };
}
