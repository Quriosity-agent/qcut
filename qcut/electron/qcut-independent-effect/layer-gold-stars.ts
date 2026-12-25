import { layerGraph } from "./layer-composition.js";
import { nearestAspect } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { temperatureMatrix } from "./plate-temperature.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function goldStarsLayout({
	width,
	height,
}: Pick<LayerSession, "width" | "height">) {
	const aspect = nearestAspect({
		aspect: width / height,
		choices: [
			"1_1",
			"3_4",
			"4_3",
			"9_16",
			"16_9",
			"5.8",
			"2_1",
			"1.85_1",
			"2.35_1",
		],
	});
	if (aspect === "1_1") return { start: 4, size: [1000, 1000], offset: 0 };
	if (["3_4", "9_16", "5.8"].includes(aspect))
		return {
			start: 2,
			size: [562, 1000],
			offset: aspect === "3_4" ? -0.0395833254 : 0,
		};
	// Landscape clips decode at 1000 px, but the authored crop uses their 1001 px display width.
	return { start: 0, size: [1001, 562], offset: 0 };
}
export function goldStarsPlan(
	session: Pick<
		LayerSession,
		"profile" | "values" | "width" | "height" | "data"
	>
) {
	const {
		profile,
		values: [speed, intensity = 0.5, color = 0.5],
	} = session;
	const { start, size, offset } = goldStarsLayout(session);
	const clips = profile.clips?.slice(start, start + 2);
	if (clips?.length !== 2) throw new Error("Missing star footage.");
	const graph = layerGraph(session);
	const [crop, balance] = materialStages(session);
	const [first, second] = clips.map((_, index) =>
		graph.stage({
			source: fragment({ bytes: crop }),
			inputs: { u_seqTexture: -1 - index },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_ScreenParams: screenParams(session),
				u_scale: [1, 1],
				u_rotation: 0,
				u_position: [0, offset],
				u_pivot: [0, 0],
				u_seqTexSize: size,
				u_cropType: 1,
				u_edgeType: 3,
				u_opacity: 1,
			},
		})
	);
	const stars = graph.blend({
		background: first,
		foreground: second,
		mode: "screen",
	});
	const [u_redVec3, u_greenVec3, u_blueVec3] = temperatureMatrix({
		temperature: 0.16,
		tint: 200 * color - 100 - 0.08,
	});
	const tinted = graph.stage({
		source: fragment({ bytes: balance }),
		inputs: { u_inputTexture: stars },
		uniforms: { u_redVec3, u_greenVec3, u_blueVec3 },
	});
	graph.blend({
		background: 0,
		foreground: tinted,
		mode: "screen",
		opacity: Math.min(1, intensity * 2),
	});
	compositeLastLayer({ graph });
	// The first decode is delayed one frame. Later passes restart at the second key.
	return { graph, clips, timing: { speed, primeOnce: true, loopStart: 0.04 } };
}
export function openGoldStars(session: LayerSession) {
	return openLayerSession({ ...session, ...goldStarsPlan(session) });
}
