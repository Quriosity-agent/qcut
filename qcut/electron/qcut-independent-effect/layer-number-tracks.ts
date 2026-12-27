import { layerAnimation } from "./layer-animation.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";

export function layerNumberTracks({
	script,
	speed,
}: {
	script: Buffer;
	speed?: number;
}) {
	const tracks = layerAnimation({ animation: script });
	const factor = layerSpeed({ speed });
	return ({ name }: { name: string }) => {
		const sample = tracks({ name: name + "#number" });
		return ({ seconds }: { seconds: number }) =>
			sample({ time: layerElapsed({ seconds, speed: factor }) });
	};
}
