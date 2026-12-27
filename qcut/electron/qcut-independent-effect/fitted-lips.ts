import { layerShader, type LayerGraph } from "./layer-composition.js";
import {
	faceSurfaceVertex,
	crowdSurface,
	vertexCount,
	faceGeometry,
} from "./tint-surface.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { decodeEffectImage } from "./texture-asset.js";

export function lipAssets({
	mesh,
	open,
	closed,
}: {
	mesh: Buffer;
	open: Buffer;
	closed: Buffer;
}) {
	return {
		geometry: faceGeometry({ bytes: mesh, crowd: true }),
		images: [open, closed],
	};
}

const lipTexture = { width: 250, height: 125 };
export const lipTextures = [lipTexture, lipTexture];

export async function decodeLips({
	images,
	signal,
}: {
	images: Buffer[];
	signal: AbortSignal;
}) {
	const pixels = await Promise.all(
		images.map((bytes) =>
			decodeEffectImage({
				bytes,
				pixels: lipTexture.width * lipTexture.height,
				signal,
			})
		)
	);
	premultiplyRgba({ pixels, rounding: "byte" });
	return pixels;
}

// Mouth states follow all XY coordinates in the same five-slot stream.
const lipVertex = faceSurfaceVertex
	.replace("out vec2 vUv;", "out vec2 vUv; flat out int openMouth;")
	.replace(
		"vUv=uv;",
		`
 openMouth=int(unpackCoord(ivec2(${crowdSurface.width}+gl_VertexID/${vertexCount},0)));
 vec2 pos=(uv-vec2(.385,.255))/vec2(.23,.115);
 vUv=vec2(pos.x,1.-pos.y);`
	);

export function lipLayer({
	graph,
	geometry,
	width,
	height,
	intensity,
}: {
	graph: LayerGraph;
	geometry: ReturnType<typeof faceGeometry>;
	width: number;
	height: number;
	intensity: number;
}) {
	const top = graph.stage({
		vertex: lipVertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { surface: -3, source: 0, opened: -4, closed: -5 },
		uniforms: { canvas: [width, height], intensity },
		source: layerShader({
			body: `
uniform vec2 canvas;
uniform sampler2D source,opened,closed;
uniform float intensity;
flat in int openMouth;
void main(){
 vec4 src=texture(source,gl_FragCoord.xy/canvas);
 vec4 dye=openMouth==1? texture(opened,vUv):texture(closed,vUv);
 float opacity=dye.a*intensity;
 vec3 base=clamp(src.rgb/max(.000001,src.a),0.,1.);
 vec3 color=base*(1.-opacity+min(dye.rgb,vec3(dye.a))*intensity);
 float alpha=src.a+opacity*(1.-src.a);
 pixel=vec4(color*alpha,alpha);
}`,
		}),
	});
	return graph.blend({ background: 0, foreground: top });
}
