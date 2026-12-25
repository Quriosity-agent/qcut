import { cubeGraph } from "./cube-stream.js";
import { multiFlatGraph } from "./multi-flat.js";
import { multiMemoryGraph, selectMemoryImages } from "./multi-memory.js";
import { multiThreeGraph } from "./multi-three.js";
import { multiStarGraph } from "./multi-star.js";
import { templateSpeed, type TemplateProfile } from "./multi-input-plan.js";
import { loadTemplate } from "./multi-input-material.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

function renderer({ effectId }: TemplateProfile) {
	switch (effectId) {
		case "7649657765509467416":
			return cubeGraph;
		case "7584420975496760639":
		case "7651847893602651416":
			return multiMemoryGraph;
		case "7584010507246488838":
		case "7603629365913586980":
		case "7587707773853388051":
			return multiFlatGraph;
		case "7565817836887690559":
			return multiStarGraph;
		default:
			return multiThreeGraph;
	}
}

export async function openMultiSession({
	profile,
	width,
	height,
	ratio,
	signal,
}: {
	profile: TemplateProfile;
	width: number;
	height: number;
	ratio?: number;
	signal: AbortSignal;
}) {
	const file = await lumiBinary();
	const create = renderer(profile);
	const { effectId, count } = profile;
	const { data, images, shaders, video } = await loadTemplate({
		profile,
		width,
		height,
		signal,
		select: profile.overlay ? selectMemoryImages : undefined,
	});
	const textures = [
		...Array.from({ length: count }, () => ({ width, height, stream: true })),
		...images.map(({ width, height }) => ({ width, height })),
		...(video
			? [{ width: video.width, height: video.height, stream: true }]
			: []),
	];
	const options = {
		data,
		width,
		height,
		effectId,
		speed: templateSpeed({ ratio }),
		textures,
		shaders,
	};
	const graph = create(options);
	const refresh = Buffer.from([1]);
	const size = width * height * 4;
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...images.map((image) => image.rgba), ...graph.geometry],
		material: {
			textures,
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
		},
		prepare: async ({ seconds, duration, input, slots }) => {
			if (slots && slots.length !== count)
				throw new Error("Incorrect template input count.");
			const packets: Uint8Array[] = [
				graph.timing({ time: seconds, seconds, duration }),
			];
			// A clip-attached effect binds its parent to every input, including cover previews.
			for (let index = 0; index < count; index++) {
				const frame = slots ? slots[index] : input;
				if (!(frame instanceof Uint8Array) || frame.byteLength !== size)
					throw new Error("Invalid template input plane.");
				packets.push(refresh, frame);
			}
			if (video) packets.push(refresh, video.frame({ seconds }));
			return packets;
		},
	});
}
