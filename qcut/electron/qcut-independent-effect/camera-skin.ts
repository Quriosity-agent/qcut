import { CAMERA_PORTRAITS } from "./camera-portrait-presets.js";
import { parseAdobeThreeDl } from "../qcut-independent-filter/adobe-three-dl.js";
import { portraitMaskEdge } from "../qcut-independent-filter/portrait-mask-layout.js";
import { filterSkinProvider } from "../qcut-independent-filter/skin-provider.js";

const cameraKinds = new Set<string>(CAMERA_PORTRAITS.map(({ kind }) => kind));
export function usesCameraSkin({ kind }: { kind: string }) {
	return cameraKinds.has(kind);
}

interface ProviderOptions {
	environment?: NodeJS.ProcessEnv;
}

export function cameraSkinBackend({ environment }: ProviderOptions = {}) {
	const provider = filterSkinProvider({ environment });
	if (provider === "qcut-coreml-skin-v1") return "coreml";
	if (provider === "qcut-onnx-skin-v1") return "cpu";
	return undefined;
}

export function cameraSkinOptions({ environment }: ProviderOptions = {}) {
	const backend = cameraSkinBackend({ environment });
	if (!backend) throw new Error("Independent camera skin model unavailable.");
	return { backend, short: 360, swing: backend === "coreml" } as const;
}

export function cameraSkinLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	let small = Math.min(width, height),
		large = Math.max(width, height);
	if (small > 360 && large > 640) {
		if (small * 640 >= large * 360) {
			small = Math.floor((small * 640) / large);
			large = 640;
		} else {
			large = Math.floor((large * 360) / small);
			small = 360;
		}
	}
	const edge = portraitMaskEdge({ small, large, portraitEffect: false });
	return {
		input: { width, height },
		mask:
			width < height
				? { width: 128, height: edge }
				: { width: edge, height: 128 },
		sample: undefined,
	};
}

export function cameraCube({ bytes }: { bytes: Buffer }) {
	const { size, values } = parseAdobeThreeDl({ text: bytes.toString("utf8") });
	const rgb =
		values instanceof Float32Array ? values : Float32Array.from(values);
	return {
		texture: { width: size, height: size, rgbCube: true },
		pixels: Buffer.from(rgb.buffer, rgb.byteOffset, rgb.byteLength),
	};
}
