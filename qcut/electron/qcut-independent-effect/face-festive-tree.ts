import { makeupMaterial } from "./makeup-material.js";
import type { FestiveAssets, FestiveOptions } from "./face-festive.js";
import {
	boothPixels,
	decodeBoothArt,
	makeupAtlasLayer,
} from "./face-booth-paint.js";
import { eyeSurface, crowdSurface } from "./tint-surface.js";
import { pupilGeometry, pupilLayer, pupilSurface } from "./face-pupil.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { rigLens } from "./head-rig.js";
import { animatedHierarchy } from "./rig-binding.js";
import { animatedVertex, rigBatch, tangentVertex } from "./rig-batch.js";
import { directionalLight } from "./rig-paint.js";
import { gemMesh, treeMaterial } from "./face-festive-tree-material.js";
import { festiveBloom } from "./face-festive-bloom.js";
import { openFrameWorker } from "./lumi-session.js";

export async function openHolidayTree({
	profile,
	width,
	height,
	signal,
	readFace,
	file,
	assets,
}: Omit<FestiveOptions, "values"> & { file: string; assets: FestiveAssets }) {
	const decoded = await Promise.all(
		profile.images.map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const images = profile.images.slice(0, 14);
	const art = boothPixels({ images, pixels: decoded.slice(0, 14) });
	const graph = layerGraph({ width, height });
	const grade = graph.stage({
		source: fragment({ bytes: assets.files[12] }),
		inputs: { u_FBOTexture: 0, u_AlbedoTexture: -10 },
		uniforms: { uniAlpha: 0.8 },
	});
	const material = makeupMaterial({ layout: "tree" });
	const makeup = makeupAtlasLayer({
		layout: "classic",
		material,
		graph,
		width,
		height,
		images,
		eye: assets.eyes,
		mask: assets.mask,
		opacity: 1,
		source: grade,
		atlas: -5,
		layeredBlush: true,
	});
	const painted = pupilLayer({
		graph,
		width,
		height,
		base: makeup.base,
		eyes: -1,
		pupils: -3,
		art: -6,
		mask: -7,
		reflect: -8,
		weights: material.iris,
		geometry: pupilGeometry({
			pupil: assets.files[3],
			cutoff: assets.files[4],
		}),
		opacity: 1,
	});
	const clips = new Map(
		profile.files
			.slice(7, 9)
			.map(({ segments }, i) => [segments.at(-1) ?? "", assets.files[i + 7]])
	);
	const hierarchy = animatedHierarchy({ scene: assets.files[5], clips });
	const colors = [-1, ...Array<number>(10).fill(0), 1, 2, 3, 4, 4, 5, 4];
	const parts = profile.nodes.map((node, i) => ({
		node,
		color: colors[i],
		bytes: node === 44 ? gemMesh({ mesh: assets.meshes[i] }) : assets.meshes[i],
	}));
	const batch = rigBatch({
		parts,
		hierarchy,
		anchor: profile.anchor,
		rigidTangents: true,
	});
	const { atlas, palette, source } = treeMaterial({ assets, profile, decoded });
	const foreground = graph.stage({
		vertex: tangentVertex({ vertex: animatedVertex({ rows: batch.rows }) }),
		source,
		geometry: batch.geometry,
		depthClear: "transparent-replace",
		inputs: {
			u_RadianceTexture: -4,
			u_IrradianceTexture: -9,
			paintImage: -11,
			attributesImage: -12,
		},
		samples: [
			{ name: "transforms", width: 4, count: batch.rows, sample: batch.sample },
			{
				name: "paints",
				width: 4,
				count: palette.length / 4,
				sample: () => palette,
			},
		],
		uniforms: {
			...directionalLight,
			"u_DirLightsDirection[0]": [0, -0.8660254, -0.5],
			"u_DirLightsIntensity[0]": 0.6,
			u_NormalIntensity: 1,
			lens: rigLens({ width, height, vertical: false }),
		},
	});
	// Stencil 42 selects the snow and stars. The opaque mesh can carry that bit in alpha.
	const glow = graph.stage({
		inputs: { foreground },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D foreground;
 void main(){
  vec4 c=texture(foreground,vUv);
  pixel=c.a>.75?c:vec4(0.);
 }`,
		}),
	});
	const bloom = festiveBloom({
		graph,
		base: glow,
		width,
		height,
		shader: assets.files[10],
	});
	graph.stage({
		inputs: { painted, foreground, bloom },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D painted,foreground,bloom;
 void main(){
  vec4 c=texture(foreground,vUv);
  vec4 bg=c.a>0.?vec4(c.rgb,1.):texture(painted,vUv);
  vec4 fg=texture(bloom,vUv);
  pixel=bg*(1.-fg.a)+fg;
 }`,
		}),
	});
	const surfaces = [eyeSurface, crowdSurface, pupilSurface];
	const empty = surfaces.map(({ width, height }) =>
		Buffer.alloc(width * height * 4)
	);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [...surfaces, ...art.textures, atlas.texture, batch.texture],
		},
		pixels: [...art.pixels, atlas.pixels, batch.pixels, ...graph.geometry],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			makeup.update({
				surface: sample?.maskSurface,
				styles: sample?.makeupStyles,
			});
			hierarchy.advance({
				seconds,
				delta: 0,
				speed: 1,
				offsets: [0, 0],
				seekOnly: true,
			});
			batch.update({ camera: sample?.camera });
			const planes = [
				sample?.eyeSurface,
				sample?.maskSurface,
				sample?.pupilSurface,
			];
			return [
				graph.timing({ seconds, duration, time: seconds }),
				...planes.flatMap((data, i) => [Buffer.of(1), data ?? empty[i]]),
			];
		},
	});
}
