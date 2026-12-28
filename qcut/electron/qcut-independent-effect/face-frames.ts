import { billboard, type ProjectedSprites } from "./face-magnifier.js";
import { layerAnimation } from "./layer-animation.js";
import { layerShader } from "./layer-composition.js";
import { faceCompositionTime } from "./lumi-face-motion.js";
import type { LumiFaceProfile } from "./lumi-face-profile.js";
import { readEffectAsset } from "./texture-asset.js";

export async function frameAnimation({
	profile,
	signal,
}: {
	profile: LumiFaceProfile;
	signal?: AbortSignal;
}) {
	const asset = profile.frames;
	if (!asset) return;
	return readEffectAsset({
		effectId: profile.effectId,
		packageHash: profile.packageHash,
		...asset,
		segments: [...asset.segments],
		signal,
	});
}

export function flyingFrames({
	animation,
	profile,
	pivot,
	speed,
	...surface
}: ProjectedSprites & {
	animation: Buffer;
	profile: LumiFaceProfile;
	pivot: () => number[];
	speed?: number;
}) {
	const { graph, inputs } = surface;
	const channel = layerAnimation({ animation });
	const [rim, windowMask, cropRim, cropMask] = [0, 1, 2, 3].map((index) =>
		billboard({ ...surface, index })
	);
	const original = inputs.baseImage;
	const main = graph.stage({
		inputs: { original, rim, windowMask },
		uniforms: {},
		clock: pivot,
		source: layerShader({
			body: `
uniform sampler2D original,rim,windowMask;
void main(){
 vec2 uv=qClock.xy+(vUv-qClock.xy)/1.2;
 vec4 detail=texture(original,uv);
 vec4 base=mix(texture(original,vUv),detail,texture(windowMask,vUv).a);
 vec4 line=texture(rim,vUv);
 pixel=line+base*(1.-line.a);
}`,
		}),
	});
	const tile = graph.stage({
		inputs: { original, cropRim, cropMask },
		uniforms: {},
		source: layerShader({
			body: `
uniform sampler2D original,cropRim,cropMask;
void main(){
 vec4 line=texture(cropRim,vUv);
 pixel=line+texture(original,vUv)*texture(cropMask,vUv).a*(1.-line.a);
}`,
		}),
	});
	let copies: number | undefined;
	for (const id of [96, 97, 98, 99, 100, 113, 115, 116]) {
		const prefix = "LumiLayer_" + id + (id === 96 ? "-trs" : "-trs-blend");
		const x = channel({ name: prefix + "#position#vector" });
		const y = channel({ name: prefix + "#position#vector", axis: 1 });
		const opacity = channel({ name: prefix + "#opacity#number" });
		const scale = channel({ name: prefix + "#scale#vector" });
		copies = graph.place({
			layer: tile,
			over: copies ? { background: copies } : undefined,
			pose: ({ seconds }) => {
				const frame = {
					time: faceCompositionTime({ profile, seconds, speed }),
				};
				return {
					x: x(frame) / 540,
					y: 1 - y(frame) / 540,
					scale: scale(frame) / 100,
					opacity: opacity(frame) / 100,
				};
			},
		});
	}
	if (!copies) throw new Error("Missing animation layers.");
	graph.blend({ background: main, foreground: copies });
}
