import { bodyPathMotion } from "./body-path-motion.js";
import type { BODY_PATHS } from "./body-path-presets.js";
import type { BodyPose } from "./effect-pose.js";
import { layerGraph } from "./layer-composition.js";
import { materialGlsl } from "./seek-graph.js";

function pathPalette({ script }: { script: Buffer }) {
	const entries = script
		.toString("utf8")
		.match(/local\s+ColorLUT\s*=\s*\{([\s\S]*?)\n\}/)?.[1];
	const colors = Array.from(
		(entries ?? "").matchAll(/\{\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\s*\}/g),
		(match) => [...match.slice(1).map(Number), 1]
	);
	if (
		!colors.length ||
		colors.some((color) => color.some((c) => !(c >= 0 && c <= 1)))
	)
		throw new Error("Invalid path palette.");
	return ({ value }: { value: number }) =>
		colors[
			Math.floor(
				Math.min(colors.length - 1, Math.max(0, value * colors.length))
			)
		];
}

const markerVertex = `#version 410 core
uniform vec4 marks[18],qClock;
out vec2 v_val,v_uv;
void main(){
 vec4 bounds=marks[gl_InstanceID];
 vec2 pt=bounds.zw, size=qClock.xy;
 vec2 start=qClock.z>0.?pt-sign(bounds.xy-pt)*vec2(9.,1.5)*8.*qClock.z:bounds.xy;
 v_uv=vec2(gl_VertexID%2,gl_VertexID/2);
 v_val=vec2(pt.x,size.y-pt.y)/size;
 vec2 p=mix(min(start,pt),max(start,pt),v_uv);
 gl_Position=vec4(p/size*2.-1.,0.,1.);
}`;

function shader({ bytes }: { bytes: Buffer }) {
	return materialGlsl({ bytes }).replace(
		"#version 300 es",
		"#version 410 core"
	);
}

function strokeShader({ bytes, curved }: { bytes: Buffer; curved: boolean }) {
	// A cubic stays inside the hull of its four control points. Include the
	// half stroke and the antialiasing fringe before skipping the distance search.
	const source = shader({ bytes });
	const bounded = curved
		? source.replace(
				"vec2 param_2 = v_p;",
				`
		vec2 lo=min(min(param.xy,param.zw),min(param_1.xy,param_1.zw));
		vec2 hi=max(max(param.xy,param.zw),max(param_1.xy,param_1.zw));
		if(any(lessThan(v_p,lo-2.))||any(greaterThan(v_p,hi+2.)))continue;
		vec2 param_2 = v_p;`
			)
		: source;
	return (
		bounded
			.replace(
				"in vec2 v_p;",
				"uniform sampler2D canvas;\nuniform vec4 qClock;\n#define v_p gl_FragCoord.xy\n"
			)
			.replace(
				/uniform\s+int u_lineCount;/,
				"\n#define u_lineCount int(qClock.x)\n"
			)
			.replace("void main()", "void stroke()") +
		`
void main(){
 stroke();
 o_fragColor+=texelFetch(canvas,ivec2(gl_FragCoord.xy),0)*(1.-o_fragColor.a);
}`
	);
}

export function bodyPathGraph({
	width,
	height,
	values,
	readPose,
	shaders,
	profile,
	script,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
	shaders: readonly Buffer[];
	script: Buffer;
	profile: (typeof BODY_PATHS)[number];
}) {
	const graph = layerGraph({ width, height });
	const [
		count = profile.defaultValue,
		texture = profile.secondaryDefault,
		color = profile.extraControls[0].defaultValue,
	] = values;
	const palette = pathPalette({ script });
	const motion = bodyPathMotion({ width, height, count, texture });
	const curves = new Float32Array(34 * 4);
	const lines = new Float32Array(17 * 4);
	const rects = new Float32Array(18 * 4);
	const coords = new Float32Array(18 * 4);
	let curveCount = 0,
		lineCount = 0;
	let canvas = 0;
	for (const [index, points] of [curves, lines].entries()) {
		canvas = graph.stage({
			source: strokeShader({ bytes: shaders[index], curved: index === 0 }),
			inputs: { canvas },
			uniforms: {
				u_strokeColor: palette({ value: color }),
				u_strokeWidth: index === 0 ? 1.8 : 1.2,
			},
			samples: [
				{
					name: "u_lines",
					width: 4,
					count: points.length / 4,
					sample: () => points,
				},
			],
			clock: () => [index === 0 ? curveCount : lineCount],
		});
	}
	for (const [index, points] of [rects, coords].entries()) {
		const label = index === 1;
		canvas = graph.stage({
			geometry: {
				points: Buffer.alloc(64),
				indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
				instances: 18,
			},
			depthClear: "particles",
			vertex: markerVertex,
			source: shader({ bytes: shaders[label ? 2 : 3] }),
			inputs: { qParticleBase: canvas },
			uniforms: label
				? { u_charColor: palette({ value: 0 }) }
				: { u_strokeColor: [0.54, 0.89, 0.2, 1] },
			samples: [{ name: "marks", width: 4, count: 18, sample: () => points }],
			clock: () => [width, height, label ? Math.min(width, height) / 720 : 0],
		});
	}
	return {
		...graph,
		indices: () => [],
		update({ seconds }: { seconds: number }) {
			const next = motion({ seconds, pose: readPose?.() ?? null });
			curveCount = next.curves.length / 8;
			lineCount = next.lines.length / 4;
			curves.fill(0).set(next.curves);
			lines.fill(0).set(next.lines);
			rects.fill(0).set(next.rects);
			coords.fill(0).set(next.coords);
		},
	};
}
