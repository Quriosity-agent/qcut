import { orbitLayer, orbitTransform } from "./layer-orbit.js";
import type { AlbumPlan } from "./layer-album.js";
import { signalPass } from "./layer-album-signal.js";
import { layerAnimation } from "./layer-animation.js";
import { layerLayout } from "./layer-layout.js";
import { gaussianPass } from "./layer-blur.js";
import { fragment } from "./seek-graph.js";
import { layerShader, type FrameTime } from "./layer-composition.js";

export function mountTexture({ name }: { name: string }) {
	switch (name) {
		case "2_1":
			return -3;
		case "5.8":
		case "2.35_1":
			return -4;
		case "4_3":
		case "1_1":
		case "3_4":
			return -5;
		case "9_16":
		case "16_9":
		case "1.85_1":
			return -2;
		default:
			throw new Error("Missing film frame aspect.");
	}
}
export function filmMount(plan: AlbumPlan) {
	const { stages, graph, width, height } = plan;
	const layout = layerLayout(plan);
	const text = plan.animation?.toString("utf8") ?? "";
	// The same parent path is repeated on three layers and continues well beyond the loop.
	const names = [
		"LumiLayer_445-trs-blend#p0_position#vector",
		"LumiLayer_445-trs-blend#p0_rotation#number",
	];
	const channels = names.map((name) => {
		const key = "['" + name + "']";
		const start = text.indexOf(key);
		if (start < 0) throw new Error("Missing film frame parent track.");
		const end = text.indexOf("\n},", start);
		if (end < 0) throw new Error("Unterminated film frame parent track.");
		const track = text.slice(start, end);
		const stop = track.search(
			/\n\s*\{\n\s*\{[^{}]*\},\s*\{(?:[3-9]|[1-9]\d+)(?:\.|,)/
		);
		if (stop < 0) throw new Error("Missing film frame cycle boundary.");
		return track.slice(0, stop) + "}";
	});
	const track = layerAnimation({
		animation: Buffer.from("local ae_keyframes={" + channels.join(",") + "}"),
	});
	const x = track({ name: names[0] }),
		y = track({ name: names[0], axis: 1 }),
		rotation = track({ name: names[1] });
	const filtered = signalPass({
		...plan,
		source: 0,
		quality: () => 0.32,
		strength: 0.18,
		sharpen: 0,
		size: 4,
	});
	const tinted = graph.stage({
		source: fragment({ bytes: stages[8] }),
		inputs: { u_inputTexture: filtered },
		uniforms: { u_intensity: 0.55 },
	});
	const soft = gaussianPass({
		width,
		height,
		graph,
		layer: 0,
		strength: 160,
		maximum: 160,
		x: stages[10],
		y: stages[9],
	});
	function position({
		childX,
		childY,
		scale,
		angle,
	}: {
		childX: number;
		childY: number;
		scale: number;
		angle: number;
	}) {
		const aspect = width / height;
		const [, , childCos, childSin] = orbitTransform({
			scale,
			angle,
		});
		const round = Math.fround;
		const anchor = round(aspect);
		const dx = round((round(childX) / 960 - 1) * aspect);
		const dy = round(1 - round(childY) / 540);
		return (frame: FrameTime) => {
			const rotationDegrees = rotation(frame);
			const [, , c, s] = orbitTransform({
				scale: 79.7,
				angle: rotationDegrees,
			});
			// Vector positions use the full aspect ratio. World matrices round each product before adding the parent translation.
			const x0 = round((round(x(frame)) / 960 - 1) * aspect);
			const y0 = round(1 - round(y(frame)) / 540);
			const tx = round(round(round(c * anchor) + s) + x0);
			const ty = round(round(round(s * anchor) - c) + y0);
			return [
				round(round(round(c * dx) - round(s * dy)) + tx),
				round(round(round(s * dx) + round(c * dy)) + ty),
				round(round(c * childCos) - round(s * childSin)),
				round(round(s * childCos) + round(c * childSin)),
			];
		};
	}
	const projection = {
		graph,
		width,
		height,
		bytes: stages[11],
		translated: true,
	};
	const base = graph.stage({
		source: layerShader({ body: "void main(){pixel=vec4(0.,0.,0.,1.);}" }),
		inputs: {},
		uniforms: {},
	});
	const backdrop = orbitLayer({
		...projection,
		layer: soft,
		base,
		clock: position({
			childX: 0.10127152705013,
			childY: -9.31861435554072,
			scale: 131.170514429109,
			angle: 0.40678893502907,
		}),
	});
	const photo = orbitLayer({
		...projection,
		layer: tinted,
		clock: position({
			childX: 0.01403704284803,
			childY: -7.9129450174687,
			scale: 100,
			angle: 0,
		}),
		base: backdrop,
	});
	const { name } = layout.placement({ id: 445 });
	const layer = mountTexture({ name });
	const mount = layout.place({ id: 445, layer });
	orbitLayer({
		...projection,
		layer: mount,
		clock: position({
			childX: -0.8683407085303,
			childY: -5.25073042570199,
			scale: 102.74319294809,
			angle: 0.40163882936682,
		}),
		base: photo,
	});
}
export function filmFlare(plan: AlbumPlan) {
	const { graph } = plan;
	const track = layerAnimation(plan);
	const channel = (key: string) =>
		track({ name: "LumiGlitchSignal_107-effect0#" + key + "#number" });
	const { place } = layerLayout(plan);
	const input = signalPass({
		...plan,
		source: 0,
		quality: channel("lowQuality"),
		strength: 1.2,
		sharpen: 0.01,
		size: 5,
		noise: 0.002,
		hue: channel("hueNoise"),
		moire: channel("moireNoise"),
	});
	let background = graph.blend({
		background: input,
		foreground: place({ id: 106, layer: -3 }),
	});
	const upper = place({ id: 104, layer: -4 }),
		lower = place({ id: 102, layer: -5 });
	background = graph.place({
		layer: 0,
		pose: { y: 1 + 202 / 512 },
		over: { background, mask: { layer: upper, mode: "alpha" } },
	});
	background = graph.place({
		layer: 0,
		pose: { y: 1 - 720 / 512 },
		over: { background, mask: { layer: lower, mode: "alpha" } },
	});
	graph.blend({
		background,
		foreground: place({ id: 101, layer: -2 }),
		mode: "screen",
	});
}
