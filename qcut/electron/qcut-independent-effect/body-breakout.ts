import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { breakoutMotion, breakoutSize } from "./body-breakout-motion.js";
import type { BodyPose } from "./effect-pose.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { maskStream } from "./portrait-mask-stream.js";
import { materialGlsl } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Options {
	file: string;
	signal: AbortSignal;
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	readMask: () => SkinMaskFrame;
	readPose?: () => BodyPose | null;
	shaders: readonly Buffer[];
	script: Buffer;
}

function breakoutSource({ bytes }: { bytes: Buffer }) {
	const text = materialGlsl({ bytes }).replace(
		"#version 300 es",
		"#version 410 core\nin vec2 vUv;\nuniform vec4 qClock,qExtra;"
	);
	return text
		.replace("in vec2 uv0;", "\n#define uv0 vUv\n")
		.replace("in vec2 v_uv;", "\n#define v_uv (vUv*qClock.xy+qClock.zw)\n")
		.replace(
			"in vec2 v_uvBackground;",
			"\n#define v_uvBackground (vUv*qClock.xy+qClock.zw)\n"
		)
		.replace(
			"in vec2 v_uvMatting;",
			"\n#define v_uvMatting (vUv*qExtra.xy+qExtra.zw)\n"
		);
}

export function openBreakout({
	file,
	width,
	height,
	maskWidth,
	maskHeight,
	readMask,
	readPose,
	shaders,
	script,
	signal,
}: Options) {
	if (!readPose || shaders.length !== 19)
		throw new Error("Missing breakout tracking or shader data.");
	const replay = breakoutMotion({ width, height, script });
	const mask = maskStream({
		width: maskWidth,
		height: maskHeight,
		orientation: "top-left",
	});
	const graph = layerGraph({ width, height });
	const { w, h } = breakoutSize({ width, height });
	const view = { width: Math.floor(w), height: Math.floor(h) };
	const half = { width: Math.floor(w / 2), height: Math.floor(h / 2) };
	const source = shaders.map((bytes) => breakoutSource({ bytes }));
	let now: ReturnType<typeof replay>;
	let primed = false;
	const scene = graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D live,held;
 void main(){pixel=qClock.x>.5?texture(held,vec2(vUv.x,1.-vUv.y)):texture(live,vUv);}`,
		}),
		inputs: { live: 0, held: -2 },
		uniforms: {},
		clock: () => [Number(!!now.held)],
	});
	const matte = graph.stage({
		source: layerShader({
			body: "uniform sampler2D person; void main(){pixel=texture(person,vUv);}",
		}),
		inputs: { person: -1 },
		uniforms: {},
		width: Math.floor(width / 2),
		height: Math.floor(height / 2),
	});
	const foreground = graph.stage({
		source: source[6],
		inputs: { _MainTex: scene },
		uniforms: {},
		...view,
		clock: () => now.transform.window,
	});
	const clipped = graph.stage({
		source: source[14].replace(
			"(vUv*qClock.xy+qClock.zw)",
			"((vUv*qClock.xy+qClock.zw)*vec2(1.,-1.)+vec2(0.,1.))"
		),
		inputs: { _MainTex: matte },
		uniforms: {},
		...half,
		clock: () => now.transform.window,
	});
	// The stretch passes run at a fixed 720x540, separate from the tracked window.
	const small = { width: 360, height: 270 };
	const full = { width: 720, height: 540 };
	const pass = (
		id: number,
		inputs: Record<string, number>,
		size = small,
		uniforms: Record<string, number> = {}
	) => graph.stage({ source: source[id], inputs, ...size, uniforms });
	const border = pass(10, { _MainTex: pass(11, { maskTexture: clipped }) });
	const inner = pass(4, { _MainTex: pass(1, { _MainTex: border }) });
	const core = pass(16, { _MainTex: pass(12, { _MainTex: inner }) });
	const horiz = pass(2, { u_mask: border, _MainTex: foreground }, small, {
		texelWidthOffset: 0.004,
	});
	const clean = pass(9, { u_mask: border, _MainTex: horiz });
	const columns = pass(15, { _MainTex: border }, { width: 1, height: 540 });
	const rows = pass(5, { _MainTex: border }, { width: 720, height: 1 });
	const stretch = pass(
		3,
		{
			u_bgMask: border,
			u_inputTex: foreground,
			u_stretchPos1: columns,
			u_stretchPos2: rows,
			_MainTex: clean,
		},
		full
	);
	const vertical = pass(17, { _MainTex: stretch }, { width: 1, height: 540 });
	let plate = pass(
		13,
		{ _MainTex: stretch, u_stretchPos: vertical, u_cameraTex: foreground },
		full
	);
	for (const [u_mask, dx, dy] of [
		[border, 0.003, 0.001],
		[inner, 0.002, 0.002],
		[core, 0.006, 0.004],
	]) {
		const blur = pass(8, { _MainTex: plate, u_mask }, small, {
			texelWidthOffset: dx,
		});
		plate = pass(
			0,
			{ _MainTex: blur, u_inputRT: plate },
			u_mask === core ? view : small,
			{ texelHeightOffset: dy }
		);
	}
	graph.stage({
		source: source[18],
		inputs: { u_background: plate, u_input: scene, u_matting: matte },
		uniforms: { u_cacheHit: 1 },
		clock: () => [...now.transform.back, ...now.transform.foreground],
	});
	compositeLastLayer({ graph });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [mask.texture, { width, height, stream: true }],
		},
		prepare: async ({ input, seconds, duration }) => {
			signal.throwIfAborted();
			const current = readMask();
			now = replay({ seconds, input, mask: current, pose: readPose() });
			mask.update({ mask: now.held?.mask ?? current });
			const packets: Buffer[] = [
				graph.timing({ time: seconds, seconds, duration }),
				Buffer.of(1),
				mask.data,
				Buffer.of(Number(!primed || !!now.held)),
			];
			if (now.held) packets.push(now.held.pixels);
			else if (!primed)
				packets.push(
					Buffer.from(input.buffer, input.byteOffset, input.byteLength)
				);
			primed = true;
			return packets;
		},
	});
}
