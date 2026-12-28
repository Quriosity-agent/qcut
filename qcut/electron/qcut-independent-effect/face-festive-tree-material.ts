import { meshObjects, meshRecords, meshVector } from "./skinned-mesh.js";
import { paintSource, paletteValues } from "./rig-paint.js";
import type { FestiveAssets, FestiveProfile } from "./face-festive.js";

// The gem has paired quiet NaNs in the unused second UV set. Leave the authored
// first UVs, tangent frame and every other attribute subject to normal validation.
export function gemMesh({ mesh }: { mesh: Buffer }) {
	const bytes = Buffer.from(mesh);
	const [item] = meshObjects({ bytes });
	const field = item.fields();
	const entries = meshRecords({
		bytes: field(0xe167a5fc, 34),
		type: 0x904eef68,
		limit: 32,
	});
	const uv = entries.find((e) => e(0x015bc5b9, 1).readUInt32LE() === 7);
	const stride = entries.reduce(
		(sum, e) => sum + e(0xbbbdb541, 3).readUInt32LE() * 4,
		0
	);
	if (
		!uv ||
		uv(0xbbbdb541, 3).readUInt32LE() !== 2 ||
		stride !== 68 ||
		uv(0x123b4b4c, 3).readUInt32LE() !== 20
	)
		throw new RangeError("Invalid gem attributes.");
	const data = meshVector({ bytes: field(0xd31fda6a, 24), width: 4 });
	for (let i = 20; i + 8 <= data.length; i += stride) {
		if (
			data.readUInt32LE(i) === 0x7fc00000 &&
			data.readUInt32LE(i + 4) === 0x7fc00000
		)
			data.fill(0, i, i + 8);
	}
	return bytes;
}

export function treeAtlas({
	images,
	decoded,
}: {
	images: readonly { width: number; height: number }[];
	decoded: Buffer[];
}) {
	if (images.length !== 17 || images.length !== decoded.length)
		throw new RangeError("Incomplete tree material.");
	const width = 3072;
	let x = 0,
		y = 0,
		h = 0;
	const tiles = images
		.map(({ width: w, height }, index) => ({ index, w, height, x: 0, y: 0 }))
		.sort((a, b) => b.height - a.height);
	for (const tile of tiles) {
		if (
			tile.w > width ||
			tile.w !== tile.height ||
			tile.w <= 0 ||
			decoded[tile.index].length !== tile.w * tile.height * 4
		)
			throw new RangeError("Invalid tree material tile.");
		if (x + tile.w > width) {
			x = 0;
			y += h;
			h = 0;
		}
		tile.x = x;
		tile.y = y;
		x += tile.w;
		h = Math.max(h, tile.height);
	}
	const height = y + h;
	if (height > 4096) throw new RangeError("Tree material atlas too large.");
	const pixels = Buffer.alloc(width * height * 4);
	const code = [];
	for (const tile of tiles) {
		const src = decoded[tile.index],
			stride = tile.w * 4;
		for (let j = 0; j < tile.height; j++)
			src.copy(
				pixels,
				4 * ((tile.y + j) * width + tile.x),
				j * stride,
				(j + 1) * stride
			);
		// Snow uses a constant albedo so the first stored tile is its MRA map.
		code.push(
			"if(i==" +
				(tile.index + 1) +
				")tile=vec3(" +
				tile.x +
				".," +
				tile.y +
				".," +
				tile.w +
				".);"
		);
	}
	const sampler = `vec4 treeMap(vec2 uv,int layer){
 int i=part*3+layer;
 vec3 tile=vec3(0.,0.,1.);
 ${code.join("\n")}
 vec2 p=tile.xy+clamp(uv*tile.z,vec2(.5),vec2(tile.z-.5));
 return texture(paintImage,p/vec2(textureSize(paintImage,0)));
 }`;
	return { texture: { width, height }, pixels, sampler };
}

export function treeMaterial({
	assets,
	profile,
	decoded,
}: {
	assets: FestiveAssets;
	profile: FestiveProfile;
	decoded: Buffer[];
}) {
	const atlas = treeAtlas({
		images: profile.images.slice(14),
		decoded: decoded.slice(14),
	});
	const palette = paletteValues({
		paints: assets.materials.map((bytes, i) => ({ bytes, map: i > 0 ? 1 : 0 })),
	});
	const source = paintSource({
		shader: assets.files[9],
		count: assets.materials.length,
	})
		.replace(
			"gl_FragColor = vec4(final_color , final_alpha);",
			"gl_FragColor = vec4(final_color,part==0||part==4?1.:.5);"
		)
		.replace("texture(paintImage,uv)", "treeMap(uv,0)")
		.replace(
			"Texture2DScale(u_MRAOTexture, FB.texcoord0, 1.0)",
			"treeMap(FB.texcoord0,1)"
		)
		.replace(
			"Texture2DScale(u_NormalTexture, FB.texcoord0, 1.0)",
			"treeMap(FB.texcoord0,2)"
		)
		.replace(
			"vec4 sampleMap(vec2 uv){",
			atlas.sampler + "\nvec4 sampleMap(vec2 uv){"
		);
	return { atlas, palette, source };
}
