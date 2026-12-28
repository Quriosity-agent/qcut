import { cameraSkinBackend } from "./camera-skin.js";
import { type layerGraph, layerShader } from "./layer-composition.js";
import { createSkinPlane } from "./portrait-skin-plane.js";
import { decodeEffectImage, readEffectAsset } from "./texture-asset.js";
import type { WarpProfile } from "./warp-asset.js";

export async function warpSkinTable({
	profile,
	signal,
}: {
	profile: WarpProfile;
	signal?: AbortSignal;
}) {
	const skin = profile.skin;
	if (!skin || profile.overlay || !cameraSkinBackend()) return;
	return readEffectAsset({
		effectId: profile.effectId,
		packageHash: profile.packageHash,
		segments: ["AmazingFeature", "resource", "images", skin.name],
		size: skin.size,
		sha256: skin.sha256,
		signal,
	});
}

const source = layerShader({
	body: `
uniform sampler2D original,mask,table;
uniform float amount;
vec3 sampleCube(float z,vec2 rg) {
 vec2 tile=vec2(mod(z,8.),floor(z*.125));
 return texture(table,tile*.125+(rg+.5)/512.).rgb;
}
void main(){
 vec4 src=texture(original,vUv);
 vec3 idx=src.rgb*63.;
 vec3 tone=mix(sampleCube(floor(idx.b),idx.rg),sampleCube(ceil(idx.b),idx.rg),fract(idx.b));
 float alpha=texture(mask,vec2(vUv.x,1.-vUv.y)).a;
 pixel=vec4(mix(src.rgb,tone,alpha*amount),src.a);
}
`,
});

export async function openWarpSkin({
	profile,
	signal,
	width,
	height,
	opacity,
}: {
	profile: WarpProfile;
	signal: AbortSignal;
	width: number;
	height: number;
	opacity: number;
}) {
	if (!profile.skin) return;
	const bytes = await warpSkinTable({ profile, signal });
	if (!bytes)
		throw new Error("Verified independent warp skin assets required.");
	const pixels = await decodeEffectImage({ bytes, pixels: 512 * 512, signal });
	const plane = createSkinPlane({ width, height });
	const amount = profile.skin.gain * opacity;
	return {
		pixels,
		textures: [plane.texture, { width: 512, height: 512 }],
		prepare: plane.prepare,
		close: plane.close,
		apply({ graph }: { graph: ReturnType<typeof layerGraph> }) {
			return graph.stage({
				source,
				uniforms: { amount },
				inputs: { original: 0, mask: -2, table: -3 },
			});
		},
	};
}
