import { compositeLastLayer } from "./source-composite.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	type PortraitPassOptions,
	portraitSeconds,
	screenParams,
} from "./portrait-pass.js";
export function paperGraph({
	width,
	height,
	shaders,
	values,
}: PortraitPassOptions) {
	const graph = layerGraph({ width, height });
	const [
		edgeColOffset = 0,
		bgColOffset = 0.1,
		size = 0.3,
		texture = 0.6613,
		filterHow = 0.65,
		speed = 0.33,
		alphaIns = 1,
	] = values;
	const u_ScreenParams = screenParams({ width, height });
	const source = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: 0, mattingmask: -1 },
		uniforms: {},
	});
	const history = [{ source, depth: 1, stride: 1, indexed: true }];
	const capture = { cache: 0, age: 1 };
	let prev = -1;
	let held = 0;
	let write = 0;
	// The color and matte must advance together. Only the first read writes the shared history slot.
	const clock = () => [
		held,
		prev,
		0,
		1,
		Math.cos(prev * 0.785),
		Math.sin(prev * 0.785),
	];
	const edge = { u_ScreenParams, lineSize: 2.5 + 5 * size };
	const v = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: {},
		history: { mattingmask: capture },
		uniforms: edge,
		clock: () => [0, 0, write, 1],
	});
	const h = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { mattingmask: v },
		uniforms: edge,
	});
	const vertex = `#version 410 core
out vec2 vUv;
out vec2 paperUv;
uniform vec4 qExtra,u_ScreenParams;
void main(){
 vUv=vec2(gl_VertexID&1,gl_VertexID>>1);
 gl_Position=vec4(2.*vUv-1.,0.,1.);
 vec2 base=(vUv*u_ScreenParams.xy-u_ScreenParams.xy*.5)/max(u_ScreenParams.x,u_ScreenParams.y);
 paperUv=(base*vec2(1.,-1.)/1.3)*mat2(qExtra.x,-qExtra.y,qExtra.y,qExtra.x)+.5;
}
`;
	graph.stage({
		vertex,
		sourceAlpha: true,
		source: fragment({ bytes: shaders[3] })
			.replace("void main", "#define iTime qClock.x\nvoid main")
			.replace(
				"#define sucaiUV vUv",
				"in vec2 paperUv;\n#define sucaiUV paperUv"
			),
		inputs: {
			trueOriTex: 0,
			myfilter: -2,
			bgSucai: -3,
			bgColLine: -4,
			edgeSucai: -5,
			edgeColLine: -6,
			peopleSucai: -7,
			mattingmask: h,
		},
		history: { orimattingMask: capture, oriTex: capture },
		uniforms: {
			u_ScreenParams,
			bgColOffset,
			edgeColOffset,
			filterHow,
			peopleSucaiAlpha: texture * 0.2,
			alphaIns,
		},
		clock,
	});
	compositeLastLayer({ graph });
	function historyTiming({
		seconds,
		duration,
		change,
	}: {
		seconds: number;
		duration: number;
		change: number;
	}) {
		const phase = portraitSeconds({ seconds }) * (0.5 + speed * 1.5) * 3;
		const bucket = Math.floor(phase);
		write = Number(change === 0 || bucket !== prev);
		if (write) {
			held = phase;
			prev = bucket;
		}
		return graph.timing({ seconds, duration, time: held });
	}
	return { ...graph, history, historyTiming };
}
