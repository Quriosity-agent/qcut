import { faceCoverage } from "./face-mask.js";
import { kiraBloom, type KiraMaterial } from "./face-kira.js";
import { fragment, historyStep } from "./seek-graph.js";
import { pairedShaders } from "./layer-vertex.js";

export function bubbleGrid() {
	const side = 55;
	const vertices: number[] = [];
	const triangles: number[] = [];
	for (let i = 0; i < side; i++) {
		for (let j = 0; j < side; j++) {
			const choice =
				Math.abs(Math.sin(i * 5993.34 + (j - 2) * 1080.12) * 3141.13) % 1;
			const jitter =
				Math.abs(Math.sin(305.3 * i + (j - 1) * 20120.54) * 43824.52) % 1;
			if (choice > 0.8 && jitter > 0.9) continue;
			const offset = 0.5 + Math.max(0.5, jitter) / 2;
			const base = vertices.length / 4;
			for (let corner = 0; corner < 4; corner++) {
				vertices.push(
					(j + offset) / side,
					(i + offset) / side,
					choice <= 0.8 ? 0.18 : 0.32,
					corner
				);
			}
			triangles.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
		}
	}
	return {
		points: Buffer.from(new Float32Array(vertices).buffer),
		indices: Buffer.from(new Uint16Array(triangles).buffer),
	};
}

export function bubbleGlitter(
	surface: Omit<KiraMaterial, "active"> & { frameRate: number }
) {
	const { graph, width, height, frameRate, controls, shaders } = surface;
	if (shaders.length !== 14 || controls.length !== 9)
		throw new Error("Incomplete bubble sparkle material.");
	const [
		spark,
		mask,
		mix,
		merge,
		alpha,
		x,
		y,
		glow,
		blur,
		edge,
		light,
		vertex,
		blurVertex,
		edgeVertex,
	] = shaders;
	const [size, number, speed, intensity, rotate, color, filter, radius, soft] =
		controls;
	const shield = faceCoverage({
		...surface,
		mask,
		scale: 180 / Math.min(width, height),
	});
	const material = pairedShaders({
		vertex,
		fragment: spark,
		mesh: true,
		replace: { iTime: "qClock.x" },
	});
	const draw = graph.stage({
		...material,
		geometry: bubbleGrid(),
		depthClear: "transparent-premultiplied",
		vertex: material.vertex
			.replace(
				"#define position vec3(qPos,0.)",
				"#define position vec3(qPos,qUv.x)"
			)
			.replace(
				"#define texcoord0 qUv",
				"#define texcoord0 (2.*vec2(int(qUv.y)&1,int(qUv.y)>>1)-1.)"
			)
			.replace(
				"maskColor.r = sin",
				"maskColor.g+=1.-maskColor.a; maskColor.r = sin"
			),
		inputs: {
			avgTexture: 0,
			maskTexture: shield,
			kiraTexture1: -4,
			// noface1.material maps slots two and three to the opposite PNGs.
			kiraTexture2: -6,
			kiraTexture3: -5,
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			numFlag: number,
			kiraScale: 5 * size,
			speed_size: 3,
			num1_rate: 1,
			num2_rate: 2,
			num3_rate: 0.8,
			lightIns: 0.8,
			hue_value: rotate * 0.1 - 0.05,
			sat_value: color,
		},
		clock: ({ seconds }) => [seconds],
	});
	let active = false;
	const source = graph.stage({
		source: fragment({ bytes: merge, replace: { mixFlag: "qClock.x" } }),
		inputs: { nowKiraTex: draw },
		history: { lastKiraTex: { cache: 0, age: 1 } },
		uniforms: { framemerge_rate: (1 - speed * 0.5) * 0.97 },
		clock: () => [Number(active)],
	});
	const output = graph.stage({
		source: fragment({
			bytes: mix,
			replace: { progressIns: "qClock.x", totaltime: "qClock.y" },
		}),
		inputs: {
			u_albedo: 0,
			kira2Texture: source,
			maskTexture: shield,
			filterTexture: -7,
		},
		uniforms: {
			u_Intensity: filter,
			kira_brightness: intensity,
			blendTye: 1,
		},
		clock: ({ seconds, duration }) => {
			// The authored [0.2, 3.0] timeline expands to fit longer clips.
			const span = Math.max(2.8, duration);
			return [1 - Math.min(1, Math.max(0, seconds / span)), Math.max(8, span)];
		},
	});
	const scale = 720 / Math.min(width, height);
	let input = output;
	for (const bytes of [x, y]) {
		input = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: input },
			uniforms: {
				inputWidth: Math.floor(width * scale),
				inputHeight: Math.floor(height * scale),
				blurSize: 2 * radius,
			},
		});
	}
	const plate = graph.stage({
		source: fragment({ bytes: alpha }),
		inputs: { u_OutputTex: input, u_InputTex: output },
		uniforms: {},
	});
	const edges = kiraBloom({
		graph,
		plate,
		edge,
		edgeVertex,
		blur,
		blurVertex,
		range: 1,
	});
	const edged = graph.stage({
		source: fragment({ bytes: light }),
		inputs: { baseTex: plate, edgeTex: edges },
		uniforms: { edgeInt: 1.5, cutoff: 0.8, bloomInt: 4 },
	});
	const bloom = kiraBloom({
		graph,
		plate: edged,
		blur,
		blurVertex,
		range: 1.5,
	});
	graph.stage({
		source: fragment({ bytes: glow, replace: { iTime: "qClock.x" } }),
		inputs: { baseTex: plate, edgedTex: edged, bluredTex: bloom },
		uniforms: { softenInt: 0.6, sharpenInt: 1, geInt: 1, u_alpha: soft },
		clock: ({ seconds }) => [seconds + 0.2],
	});
	const step = historyStep({ frameRate });
	return {
		history: [{ source, depth: 1, stride: 1 }],
		advance(frame: { seconds: number; duration: number }) {
			const change = step(frame);
			if (change !== 1) active = change === 2;
			return change;
		},
	};
}
