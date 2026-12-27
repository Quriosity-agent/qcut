import { materialGlsl } from "./seek-graph.js";

export function subpixelPoints({
	vertex,
	fragment,
	replace,
}: {
	vertex: Buffer;
	fragment: Buffer;
	replace: Record<string, string>;
}) {
	const version = "#version 300 es";
	const entry = "void main()";
	const vs = materialGlsl({ bytes: vertex, replace });
	const fs = materialGlsl({ bytes: fragment });
	if (
		!vs.includes("gl_InstanceID") ||
		!vs.includes("gl_PointSize") ||
		!vs.includes("u_ScreenParams") ||
		!fs.includes("gl_PointCoord") ||
		![vs, fs].every((code) => code.includes(entry) && code.includes(version))
	) {
		throw new Error("Invalid procedural point material.");
	}
	// The GL rasterizer snaps small points to the pixel grid. Interpolate from
	// the original center and reserve a one-pixel margin for fractional sizes.
	const pointVertex =
		vs
			.replace(version, "#version 410 core\nuniform vec4 qClock;")
			.replace(/\bgl_InstanceID\b/g, "gl_VertexID")
			.replace(entry, "void spawnPoint()") +
		`
flat out vec3 qSprite;
void main(){
 spawnPoint();
 qSprite=vec3((gl_Position.xy+vec2(1.0))*0.5*u_ScreenParams.xy,gl_PointSize);
 gl_PointSize=ceil(gl_PointSize)+2.0;
}`;
	const source = fs
		.replace(version, "#version 410 core")
		.replace(entry, "flat in vec3 qSprite;\nvoid main()")
		.replace(
			/\bgl_PointCoord\b/g,
			"((gl_FragCoord.xy-qSprite.xy)/qSprite.z+0.5)"
		);
	return { vertex: pointVertex, source };
}
