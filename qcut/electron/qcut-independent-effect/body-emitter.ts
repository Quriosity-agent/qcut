import { emitterMotion, type Emitter } from "./body-emitter-motion.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { bodySprite } from "./body-sprite.js";
import type { BodyPose } from "./effect-pose.js";
interface Options {
	profile: Emitter;
	width: number;
	height: number;
	frameRate: number;
	readPose?: () => BodyPose | null;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}
function composite({ bytes, fire }: { bytes: Buffer; fire: boolean }) {
	const source = fragment({
		bytes,
		replace: {
			u_flashAlpha: "qClock.y",
			u_chroTimer: "qClock.z",
			hue: "qClock.w",
		},
	}).replace(
		/uniform\s+int\s+(flashOn|chromOn)\s*;/g,
		"\n#define $1 int(qClock.x)\n"
	);
	if (!fire) return source;
	return source.replace(
		/#ifdef\s+flashOn[\s\S]*?#endif\s*#endif/,
		"if(qClock.x>0.)baseColor.rgb=flashEffect(baseColor.rgb,u_flashAlpha);"
	);
}
export function bodyEmitterGraph({
	profile,
	width,
	height,
	shaders,
	frameRate,
	readPose,
	values,
}: Options) {
	if (profile.needsPose && !readPose)
		throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = emitterMotion({
		profile,
		aspect: height / width,
		frameRate,
		values,
	});
	const rings = profile.layout === "rings";
	let light = 0;
	for (const index of profile.streams.keys()) {
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[0],
			texture: -2 - index,
			previous: light,
			mask: "behind",
			rotate: rings,
			maskTexture: rings ? "u_Matting" : "mattingTexture",
			straight: !rings,
			clock: () => motion.transform({ index }),
		});
	}
	graph.stage({
		source: composite({ bytes: shaders[1], fire: profile.layout === "flame" }),
		inputs: { baseTex: 0, seqTex: light },
		uniforms: { seqOn: 1, alpha: 1, u_zoomScale: 1 },
		clock: motion.mix,
	});
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose?.() ?? null });
		},
	};
}
