import { fitGeometry } from "./face-fit.js";
import { glossVertex } from "./face-gloss-material.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";
import type { FestiveAssets } from "./face-festive.js";

function faceReflection({ bytes }: { bytes: Buffer }) {
	let source = fragment({ bytes })
		.replace(/^#define AE_(FACE|TEETH)SEG_ENABLE 1$/gm, "")
		.replace("varying vec3 normal0;", "in vec3 axis;\n#define normal0 axis\n")
		.replace("varying vec3 pos0;", "in vec3 incident;\n#define pos0 incident\n")
		.replace("#define uv1 vUv", "in vec2 screenUV;\n#define uv1 screenUV")
		.replace("mat3(uModel) * normal0", "normal0")
		.replace(
			"sampler2D envTexture, float rotation",
			"float row, float rotation"
		)
		.replace(
			"texture2D(envTexture, uv)",
			"texture(facePaint,vec2(uv.x,(uv.y+row+12.)/15.))"
		)
		.replace("in vec2 vUv;", "in vec2 vUv;\nuniform sampler2D facePaint;")
		.replace(
			/, uEnviroment([23]?), uRotation/g,
			(_full, key: string) => ", " + (Number(key || 1) - 1) + "., uRotation"
		);
	const slots = [
		"uAlbedoMask",
		"uBaseTexture",
		"uEnviromentMask2",
		"uEnviromentMask3",
		"uNormalTexture",
		"uEmissiveTexture",
	];
	for (const [i, key] of slots.entries()) {
		source = source.replace(
			"texture2D(" + key + ", uv0)",
			"texture(facePaint,vec2(uv0.x,(uv0.y+" + i + ".)/7.5))"
		);
	}
	return source.replace(
		"texture2D(uEnviromentMask, uv0)",
		"texture(facePaint,vec2(uv0.x,uv0.y/7.5))"
	);
}
export function winterPaint({
	assets,
	graph,
	base,
	width,
	height,
	opacity,
}: {
	assets: FestiveAssets;
	graph: LayerGraph;
	base: number;
	width: number;
	height: number;
	opacity: number;
}) {
	const geometry = fitGeometry({ bytes: assets.files[3] });
	if (opacity < 0.01) return { geometry, base };
	const focal = 1.9988246 * Math.max(width, height);
	const pass = graph.stage({
		geometry,
		vertex: glossVertex,
		source: faceReflection({ bytes: assets.files[8] }),
		depthClear: "transparent-replace",
		inputs: { uBasic: base, surface: -4, facePaint: -11 },
		uniforms: {
			unproject: [width / focal, height / focal],
			u_WorldSpaceCameraPos: [0, 0, 0],
			uRoughness: 0.15,
			uMetallic: 1,
			uOpacity: 1,
			intensity: 1,
			uAlbedoColor: [1, 1, 1, 0.6381],
			uLight1Color: [1, 1, 1, 0.341531],
			uLight1Dir: [0, -0.5, -1],
			uLight2Color: [1, 1, 1, 0.276121],
			uLight2Dir: [0, -6.4, -0.3],
			uLight3Dir: [-1.3, 0.081, -1],
			uLight4Dir: [1.412, 0.025, -1],
			uRotation: 0,
			uEnvExposure: 0.35,
			uEnviromentNormalInt: 0.8,
			uRotation2: 0,
			uEnvExposure2: 1,
			uEnviromentNormalInt2: 0.8,
		},
	});
	return {
		geometry,
		base: graph.blend({ background: base, foreground: pass }),
	};
}
