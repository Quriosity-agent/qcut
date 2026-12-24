import type { SceneClock } from "./scene-clock.js";

const driven: Record<SceneClock, Record<string, string>> = {
	rhythm: {
		uTime: "progress",
		uScale:
			"1.+(intensity>=1.?0.:.15*exp2(-10.*(intensity<0.?0.0059:intensity)))",
		uBrightness: ".3*(1.-(intensity<0.?0.0061:intensity))",
		uShake: ".05*pow(1.-(intensity<0.?0.006:intensity),2.)",
		uRatio: "float(textureSize(uTexture,0).x)/float(textureSize(uTexture,0).y)",
	},
	oscillation: {
		u_time: "0.208333333333",
		u_offsetAmp: "progress",
		u_ghostAlpha: "intensity",
	},
	trails: { u_time: "progress" },
	grid: { u_time: "progress" },
	pulse: {
		u_time: "progress",
		u_pulseStrength: "intensity",
		u_brightness: "1.0+1.8*intensity",
		u_stretchAmount: "0.03*intensity",
		u_chromaticOffset: "0.018*intensity",
	},
	beat: {
		u_time: "progress",
		ratio:
			"float(textureSize(u_texture,0).x)/float(textureSize(u_texture,0).y)",
	},
	radial: {
		u_time: "progress",
		u_pulseAmp: "intensity",
		u_chromatic: "intensity",
		ratio: "float(textureSize(texture1,0).x)/float(textureSize(texture1,0).y)",
		u_dirMode: "progress>=2.9741379?2.0:1.0",
	},
};

// Only parse numeric and vector literals from the pinned single-plane material.
export function planeUniforms({ text }: { text: string }) {
	const values: Record<string, number | number[]> = {};
	for (const [, key, number, vector] of text.matchAll(
		/(\w+):\{value:(?:([.\d-]+)|new THREE\.Vector[23]\(([-.,\d]+)\))\}/g
	)) {
		const value = vector ? vector.split(",").map(Number) : [Number(number)];
		if (value.length > 4 || !value.every(Number.isFinite))
			throw new Error("Invalid scene uniform.");
		values[key] = vector ? value : value[0];
	}
	return values;
}

export function sceneMaterial({
	text,
	clock,
}: {
	text: string;
	clock: SceneClock;
}) {
	const fragments = [...text.matchAll(/fragmentShader[:=]\s*`([^`]+)`/g)];
	if (fragments.length !== 1 || fragments[0][1].includes("${"))
		throw new Error("Invalid single-plane material.");
	let body = fragments[0][1];
	for (const [key, expression] of Object.entries(driven[clock])) {
		const declaration = new RegExp(`uniform\\s+float\\s+${key}\\s*;`);
		if (!declaration.test(body)) throw new Error("Missing scene uniform.");
		body = body
			.replace(declaration, "")
			.replace(new RegExp(`\\b${key}\\b`, "g"), `(${expression})`);
	}
	const uniforms = planeUniforms({ text });
	if (clock === "trails") uniforms.u_resolution = [600, 600];
	return {
		text:
			"exports.source=`uniform float progress;uniform float intensity;\n" +
			body +
			"`;",
		uniforms,
	};
}
