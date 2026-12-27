import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";

// Front, back and rim share an indexed depth target. Only the latter two receive the scene lights.
export function doorSurface({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes })
		.replace(
			"normalize(v_nDirWS)",
			"(side==1?normalize(v_nDirWS)*.5+vec3(.5):normalize(v_nDirWS))"
		)
		.replaceAll(/varying\s+vec3\s+/g, "in vec3 ")
		.replace(
			"uniform mat4 u_Model;",
			`
flat in int side;
uniform sampler2D photo;
uniform float aspect;
mat4 doorModel(){
 float c=qClock.x,s=qClock.y;
 return mat4(.66*aspect*c,0.,.66*aspect*s,0.,0.,.66,0.,0.,-.15*s,0.,.15*c,0.,.66*aspect*qExtra.y,0.,-2.04,1.);
}
#define u_Model doorModel()
`
		)
		.replace(
			/void\s+main\s*\(\s*\)\s*\{/,
			"void main(){if(side==0){pixel=texture(photo,vUv);return;}"
		)
		.replace(
			/(_f37\(u_inputTexture,[^)]*\)\.xyz)/,
			"(side==1?_f37(u_inputTexture,(vUv-vec2(.9,.5))/.65+vec2(.9,.5),vec2(0.),0).rgb:$1)"
		);
	if (
		!source.includes("doorModel()") ||
		!source.includes("side==0") ||
		!source.includes("side==1")
	)
		throw new Error("Invalid door surface.");
	return source;
}
export function doorLight({
	width,
	height,
	right,
}: {
	width: number;
	height: number;
	right: boolean;
}) {
	return {
		u_ScreenParams: screenParams({ width, height }),
		u_texScale: 1.6,
		u_uvRotate: 12.6,
		u_albedoColor: [1, 1, 0.99999, 1],
		u_roughness: 1,
		u_normInt: right ? 1 : 0.69,
		u_envMipLevel: Number(right),
		u_envInt: 1,
		u_envRot: -1.6 * Math.PI,
		u_dirLightEnabled: 1,
		u_dirLightDirection: right
			? [-0.141247, -0.077672, -0.98692]
			: [-0.141247, -0.076983, -0.98698],
		u_dirLightColor: right
			? [0.968891, 0.7908689, 0.2568036]
			: [0.8988956, 0.8011538, 0.5004118],
		u_dirLightIntensity: 1,
		u_pointLightEnabled: 1,
		u_pointLightPosition: [3.6, 16.4, right ? 0.092 : 0.92],
		u_pointLightColor: right
			? [0.8833411, 0.6639518, 0.3852681]
			: [0.9066729, 0.6818876, 0.3672385],
		u_pointLightIntensity: 21.5,
		u_pointLightAttenRangeInv: right ? 1 : 0.001,
		u_spotLightEnabled: 1,
		u_spotLightPosition: [3.5, right ? 3.2 : 3.3, 2.5],
		u_spotLightColor: right ? [1, 1, 1] : [0.9961114, 0.8403251, 0.5467845],
		u_spotLightIntensity: 1,
		u_spotLightAttenRangeInv: 0.001,
		u_spotLightInnerAngleCos: Math.PI / 6,
		u_spotLightOuterAngleCos: (Math.PI * 8) / 9,
		u_spotLightDirection: [
			0,
			-Math.sin((84.2 * Math.PI) / 180),
			-Math.cos((84.2 * Math.PI) / 180),
		],
		u_enableToneMapping: Number(!right),
		u_toneMappingType: right ? 4 : 0,
		u_lightingBlend: right ? 0.5 : 0.83,
	};
}
