import { untaggedTable } from "./jpeg-table.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { decodeEffectImage, readEffectAsset } from "./texture-asset.js";

export interface MaterialPin {
	file: string;
	size: number;
	sha256: string;
}
export interface TexturePin extends MaterialPin {
	jpegTable?: boolean | "numeric";
	highByte?: boolean;
	name: string;
	width: number;
	height: number;
}
interface MaterialProfile {
	effectId: string;
	packageHash: string;
	fragment: MaterialPin;
	animation?: MaterialPin;
	stages?: readonly MaterialPin[];
	kernel?: MaterialPin;
	kernelVertex?: MaterialPin;
	textures: readonly TexturePin[];
}
export async function readMaterial({
	profile,
	signal,
}: {
	profile: MaterialProfile;
	signal?: AbortSignal;
}) {
	const read = (pin: MaterialPin | undefined) =>
		pin &&
		readEffectAsset({
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			segments: pin.file.split("/"),
			size: pin.size,
			sha256: pin.sha256,
			signal,
		});
	const [fragment, animation, kernel, kernelVertex, stages, ...textures] =
		await Promise.all([
			read(profile.fragment),
			read(profile.animation),
			read(profile.kernel),
			read(profile.kernelVertex),
			Promise.all((profile.stages ?? []).map(read)),
			...profile.textures.map(read),
		]);
	if (
		!fragment ||
		(profile.animation && !animation) ||
		(profile.kernel && (!kernel || !kernelVertex)) ||
		stages.some((bytes) => !bytes) ||
		textures.some((bytes) => !bytes)
	)
		return null;
	return { fragment, animation, kernel, kernelVertex, stages, textures };
}

export type Premultiply = string | { name: string; rounding: "floor" | "byte" };
async function decodeJpegTable({
	bytes,
	width,
	height,
	signal,
}: {
	bytes: Buffer;
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	signal.throwIfAborted();
	if (bytes.length < 2 || bytes.readUInt16BE(0) !== 0xffd8)
		throw new Error("Invalid JPEG color table.");
	const image = await loadImage(bytes);
	signal.throwIfAborted();
	if (image.width !== width || image.height !== height)
		throw new Error("Invalid color table dimensions.");
	const canvas = createCanvas(width, height);
	canvas.getContext("2d").drawImage(image, 0, 0);
	return Buffer.from(canvas.data());
}
export async function decodeMaterialTextures({
	profile,
	data,
	signal,
	premultiply,
}: {
	profile: MaterialProfile;
	data: { textures: readonly (Buffer | null | undefined)[] };
	signal: AbortSignal;
	premultiply?: Premultiply;
}) {
	const target =
		typeof premultiply === "string" ? premultiply : premultiply?.name;
	const round = typeof premultiply === "object" ? Math.floor : Math.round;
	const textures = profile.textures.map(({ name, width, height }) => ({
		name,
		width,
		height,
	}));
	const pixels = await Promise.all(
		textures.map(async ({ name, width, height }, i) => {
			const bytes = data.textures[i];
			if (!bytes) throw new Error("Missing material texture.");
			if (profile.textures[i].highByte)
				return decodeLayerPng({
					png: bytes,
					width,
					height,
					signal,
					highByte: true,
				});
			const { jpegTable } = profile.textures[i];
			const rgba = jpegTable
				? await decodeJpegTable({
						bytes: jpegTable === "numeric" ? untaggedTable({ bytes }) : bytes,
						width,
						height,
						signal,
					})
				: await decodeEffectImage({
						bytes,
						pixels: width * height,
						signal,
					});
			if (name === target || target === "*") {
				for (let p = 0; p < rgba.length; p += 4) {
					const alpha = rgba[p + 3];
					if (alpha === 255) continue;
					for (let c = p; c < p + 3; c++)
						rgba[c] =
							typeof premultiply === "object" && premultiply.rounding === "byte"
								? (rgba[c] * (alpha + 1)) >> 8
								: round((rgba[c] * alpha) / 255);
				}
			}
			return rgba;
		})
	);
	return { pixels, textures };
}
