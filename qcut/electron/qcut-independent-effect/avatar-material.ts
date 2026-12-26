import { bindAvatar } from "./avatar-bind.js";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { decodeLayerPng } from "./rgba-texture.js";
import { textureBytes } from "./sequence-material.js";
import { readEffectAsset } from "./texture-asset.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { avatarMesh, avatarPart, expressionDefaults } from "./avatar-mesh.js";

type Pin = readonly [file: string, size: number, sha256: string];
interface Surface {
	mesh: Pin;
	companion?: Pin;
	binding?: "rest" | "named";
	material: Pin;
	maps: readonly Pin[];
	offset?: readonly [number, number, number];
	pitch?: number;
	yaw?: number;
}
export interface AvatarProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "streams" | "requiresMatte"> {
	kind: "face-avatar";
	requiresMatte: false;
	compact: boolean;
	direct: boolean;
	scale: readonly [number, number];
	translation: readonly [number, number, number];
	power: number;
	samples?: 2;
	shading?: "unlit" | "standard" | "radiance";
	fragment?: Pin;
	scene: Pin;
	parts: readonly Surface[];
}

export async function avatarAssets({
	profile,
	signal,
}: {
	profile: AvatarProfile;
	signal?: AbortSignal;
}) {
	const cache = new Map<string, Promise<Buffer | null>>();
	function read([file, size, sha256]: Pin) {
		const stored = cache.get(file);
		if (stored) return stored;
		const result = readEffectAsset({
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			segments: ["AmazingFeature", ...file.split("/")],
			size,
			sha256,
			signal,
		});
		cache.set(file, result);
		return result;
	}
	const [scene, fragment, ...parts] = await Promise.all([
		read(profile.scene),
		profile.fragment && read(profile.fragment),
		...profile.parts.map(async (part) => {
			const [file, material, companion, ...maps] = await Promise.all([
				read(part.mesh),
				read(part.material),
				part.companion && read(part.companion),
				...part.maps.map(read),
			]);
			if (
				!file ||
				!material ||
				companion === null ||
				!maps.every((value) => value !== null)
			)
				return null;
			return { file, companion, material, maps };
		}),
	]);
	if (!scene || fragment === null || !parts.every((part) => part !== null))
		return;
	return { scene, fragment, parts };
}

export function avatarLighting({ material }: { material: Buffer }) {
	function field({ name }: { name: string }) {
		const key = Buffer.from("u_" + name);
		const offset = material.indexOf(key);
		if (offset < 0) throw new Error("Missing avatar lighting field.");
		return offset + key.length + 8;
	}
	const scalar = (name: string) => material.readDoubleLE(field({ name }));
	function tint({ name }: { name: string }) {
		const start = field({ name });
		return Array.from({ length: 3 }, (_, i) =>
			material.readFloatLE(start + i * 4)
		);
	}
	const values = [
		...tint({ name: "SColor" }),
		scalar("RampThreshold"),
		...tint({ name: "HColor" }),
		scalar("RampSmooth"),
		...tint({ name: "Specular" }),
		scalar("Shininess"),
	];
	if (
		!values.every((v) => Number.isFinite(v) && v >= 0) ||
		values[7] === 0 ||
		scalar("Alpha") !== 1
	)
		throw new Error("Unsupported avatar lighting.");
	return values;
}

const pngHeader = Buffer.from("89504e470d0a1a0a", "hex");
export function avatarImage({ bytes }: { bytes: Buffer }) {
	if (bytes.subarray(0, 8).equals(pngHeader)) return bytes;
	const start = bytes.indexOf(pngHeader);
	if (
		!bytes.subarray(0, 20).equals(Buffer.from("%SerializedFormat%@\n")) ||
		start < 12 ||
		bytes.readUInt32LE(start - 12) !== 0x6d26b879 ||
		bytes.readUInt32LE(start - 8) !== 2 ||
		bytes.readUInt32LE(start - 4) !== bytes.length - start
	)
		throw new Error("Invalid embedded avatar image.");
	return bytes.subarray(start);
}
export async function avatarTexture({
	bytes: encoded,
	signal,
	premultiply,
}: {
	bytes: Buffer;
	premultiply: boolean;
	signal: AbortSignal;
}) {
	signal.throwIfAborted();
	const bytes = avatarImage({ bytes: encoded });
	if (bytes[25] === 6) {
		const width = bytes.readUInt32BE(16),
			height = bytes.readUInt32BE(20);
		const pixels = await decodeLayerPng({
			png: bytes,
			width,
			height,
			signal,
			premultiply,
		});
		return { pixels, texture: { width, height } };
	}
	const image = await loadImage(textureBytes({ png: bytes }));
	signal.throwIfAborted();
	const { width, height } = image;
	if (width < 1 || height < 1 || width * height > 16777216)
		throw new RangeError("Unexpected avatar map dimensions.");
	const canvas = createCanvas(width, height);
	canvas.getContext("2d").drawImage(image, 0, 0);
	return { texture: { width, height }, pixels: Buffer.from(canvas.data()) };
}

export async function prepareAvatar({
	profile,
	signal,
}: {
	profile: AvatarProfile;
	signal: AbortSignal;
}) {
	const assets = await avatarAssets({ profile, signal });
	if (!assets) throw new Error("Missing or invalid avatar assets.");
	const { active, values } = expressionDefaults({ scene: assets.scene });
	const parts = assets.parts.map((part, i) => {
		const loaded = avatarPart({ ...part, active });
		const binding = profile.parts[i].binding;
		if (binding)
			bindAvatar({
				surface: loaded.surface,
				scene: binding === "named" ? assets.scene : undefined,
			});
		return loaded;
	});
	const surface = avatarMesh({ parts });
	const lighting = profile.shading ? [] : assets.parts.flatMap(avatarLighting);
	const images = await Promise.all(
		assets.parts.flatMap(({ maps }) =>
			maps.map((bytes) =>
				avatarTexture({
					bytes,
					signal,
					premultiply: profile.shading !== "unlit",
				})
			)
		)
	);
	return {
		values,
		fragment: assets.fragment,
		material: assets.parts[0].material,
		lighting,
		geometry: surface.geometry,
		textures: [surface.texture, ...images.map((image) => image.texture)],
		pixels: [surface.pixels, ...images.map((image) => image.pixels)],
	};
}
