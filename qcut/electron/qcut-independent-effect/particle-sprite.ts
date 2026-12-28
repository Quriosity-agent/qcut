import { materialGlsl } from "./seek-graph.js";

export function particleSprite({
	vertex,
	shader,
	instances,
	bindings = "",
	replace,
}: {
	vertex: Buffer;
	shader: Buffer;
	instances: number;
	bindings?: string;
	replace?: Record<string, string>;
}) {
	const points = Buffer.from(
		new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1])
			.buffer
	);
	const indices = Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer);
	const prefix = "#version 410 core\nuniform vec4 qClock;\n";
	const projection =
		"mat4(1.73205078*u_ScreenParams.y/u_ScreenParams.x,0.,0.,0.,0.,1.73205078,0.,0.,0.,0.,-1.00019991,-1.,0.,0.,-.20002,0.)";
	return {
		vertex: materialGlsl({
			bytes: vertex,
			replace: { u_Projection: projection, ...replace },
		})
			.replace("#version 300 es", prefix + bindings)
			.replace("layout(location = 2)", "layout(location = 1)"),
		source: materialGlsl({ bytes: shader }).replace("#version 300 es", prefix),
		geometry: { points, indices, instances },
		depthClear: "particles" as const,
	};
}
