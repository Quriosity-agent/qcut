import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { lumiPhase } from "./lumi-material.js";
import { inlineMaterial } from "./scene-inline.js";
import { tween } from "./scene-clock.js";
import { sceneFaces, sceneSide } from "./scene-surface.js";
import { cardCamera, cardFrame, cardVertex } from "./scene-card-camera.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { SCENE_CARDS_PRESETS } from "./scene-cards-presets.js";
export type SceneCardsKind = (typeof SCENE_CARDS_PRESETS)[number]["kind"];
export function isSceneCards(kind: string): kind is SceneCardsKind {
	return SCENE_CARDS_PRESETS.some((p) => p.kind === kind);
}
function quintic(frame: Parameters<typeof tween>[0]) {
	return curve({ k: tween(frame), power: 5 });
}
const positions = [
	[-4, 4, -1],
	[3, 4, -2],
	[-7, -2, -1.5],
	[7, -1, -2.5],
];
export function kineticFrame({ ms }: { ms: number }) {
	const enter = quintic({ ms, start: 0, span: 1000 });
	const spread = quintic({ ms, start: 1000, span: 1000 });
	const exit = quintic({ ms, start: 2200, span: 800 });
	const drift = quintic({ ms, start: 2000, span: 1000 });
	const angle = -2 * Math.PI * (enter + spread);
	return cardFrame({
		camera: cardCamera(),
		cards: [
			{ z: -20, size: 30, light: -1 },
			{
				y: -10 * (1 - enter),
				pitch: angle,
				yaw: angle,
				roll: angle,
				size: 6 - spread + 5 * exit,
			},
			...positions.map(([x, y, z]) => ({
				x: spread * x + Math.sign(x) * drift,
				y: y * spread,
				z: z * spread,
				size: 5 * spread,
			})),
		],
	});
}
function cosine(frame: Parameters<typeof tween>[0]) {
	return 0.5 - 0.5 * Math.cos(Math.PI * tween(frame));
}
function cubic(frame: Parameters<typeof tween>[0]) {
	return 1 - (1 - tween(frame)) ** 3;
}
export function corridorFrame({ ms }: { ms: number }) {
	const approach = cosine({ ms, start: 50, span: 1450 });
	const fly = cubic({ ms, start: 1500, span: 1450 });
	const turn = cubic({ ms, start: 2350, span: 250 });
	const light = cosine({ ms, start: 1500, span: 1450 });
	const camera = cardCamera({
		x: 8 * (approach - fly),
		y: 10 * (approach - fly),
		z: 10 - 15 * approach - 65 * fly,
		targetZ: -40 * (approach + fly),
	});
	const subs = Array.from({ length: 6 }, (_, i) => {
		const start = 100 + i * 80;
		const t = cosine({ ms, start, span: 1500 - start });
		const dir = i % 2 === 0 ? 1 : -1;
		return {
			x: 12 * t * dir,
			z: -0.1 - (14.9 + 10 * i) * t,
			light: 0.8 - 0.1 * i,
			alpha: tween({ ms, start, span: 60 }) * (1 - turn),
			yaw: -dir * Math.PI * 0.25 * (t + turn),
		};
	});
	return cardFrame({
		camera,
		cards: [{ z: -80, light: 0.2 + 0.8 * light }, ...subs, {}],
	});
}

const cylinder = [
	[10, 8, -5, -120, 0.9],
	[0, 8, -10, 180, 0.86],
	[-10, 8, -5, 120, 0.82],
	[10, 0, 0, -90, 0.74],
	[0, 0, -10, 180, 0.67],
	[-10, 0, 0, 90, 0.6],
	[10, -8, 5, -60, 0.53],
	[0, -8, 10, 0, 0.46],
	[-10, -8, 5, 60, 0.4],
];
function curve({ k, power }: { k: number; power: number }) {
	return k < 0.5 ? 0.5 * (2 * k) ** power : 1 - 0.5 * (2 - 2 * k) ** power;
}
export function cylinderFrame({ ms }: { ms: number }) {
	const path = cosine({ ms, start: 100, span: 2800 });
	const camera = cardCamera({
		x: 3 * Math.sin(Math.PI * path),
		y: 4 * Math.sin(2 * Math.PI * path),
		z: 14 - 70 * path,
		targetZ: -70 * path,
	});
	const rotate = ({ start }: { start: number }) =>
		curve({ k: tween({ ms, start, span: 1200 }), power: 2 });
	const twist =
		(Math.PI / 6) * (rotate({ start: 100 }) - rotate({ start: 1300 }));
	const leave = cubic({ ms, start: 2100, span: 600 });
	const panels = cylinder.map(([x, y, z, angle, light], index) => {
		const start = 100 + 80 * Math.floor(index / 3);
		const span = (2500 - start) / 2;
		const fold =
			cosine({ ms, start, span }) - cosine({ ms, start: start + span, span });
		return {
			x: y < 0 ? x * (1 + 0.8 * leave) : x,
			y: index === 7 ? y - 10 * leave : y,
			z,
			twist,
			size: 5,
			aspect: 8 / 5,
			light,
			yaw: ((angle + 90 * fold) * Math.PI) / 180,
		};
	});
	return cardFrame({
		camera,
		cards: [
			{ size: 14, light: 1 - 0.32 * cubic({ ms, start: 50, span: 450 }) },
			{
				size: 14,
				z: -70,
				light:
					0.5 +
					0.5 * curve({ k: tween({ ms, start: 2000, span: 950 }), power: 3 }),
			},
			...panels,
		],
	});
}
export function openSceneCards(
	session: LayerSession & { kind: SceneCardsKind }
) {
	const graph = cardGraph({
		...session,
		text: materialStages(session)[0].toString("utf8"),
	});
	return openLayerSession({ ...session, graph });
}
export function cardGraph(
	session: Pick<LayerSession, "width" | "height" | "values"> & {
		kind: SceneCardsKind;
		text: string;
	}
) {
	const graph = layerGraph(session);
	const kinetic = session.kind === "kinetic-cards",
		folded = session.kind === "folding-cylinder",
		count = kinetic ? 6 : folded ? 11 : 8;
	const sample = kinetic
		? kineticFrame
		: folded
			? cylinderFrame
			: corridorFrame;
	const time = ({ seconds }: { seconds: number }) => ({
		ms: 3000 * lumiPhase({ seconds, speed: session.values[0] ?? 0.5 }),
	});
	const { text } = session;
	const replace: Record<string, string> = kinetic
		? { blurRadius: "qClock.x" }
		: { u_brightness: "style.x", [folded ? "opacity" : "u_alpha"]: "style.y" };
	const { source } = inlineMaterial({ text, replace });
	let shader = source
		.replace("varying vec3 vWorldPosition;", "")
		.replace("out vec4 pixel;", "out vec4 pixel;\nflat in vec2 style;");
	if (kinetic)
		shader =
			shader.replace("void main()", "void background()") +
			`
void main(){
 if(style.x<0.) background();
 else pixel=texture(map,vUv);
}`;
	graph.stage({
		source: shader,
		vertex: cardVertex({ count }),
		geometry: sceneFaces({ count }),
		depthClear: kinetic ? "black" : "transparent",
		width: sceneSide,
		height: sceneSide,
		uniforms: kinetic ? { resolution: [1000, 1000] } : {},
		inputs: { [kinetic ? "map" : "texture1"]: 0 },
		clock: kinetic
			? (frame) => [10 * quintic({ ...time(frame), start: 0, span: 500 })]
			: undefined,
		samples: [
			{
				name: "qCards",
				width: 4,
				count: count * 3,
				sample: (f) => sample(time(f)),
			},
		],
	});
	compositeLastLayer({ graph });
	return graph;
}
