import { type ClipPin, openLayerClips } from "./layer-video.js";
import { openFrameWorker } from "./lumi-session.js";
import type { MaskProfile } from "./face-mask.js";

type Layer = Parameters<typeof openFrameWorker>[0];

export function maskClipIndex({
	seconds,
	clip,
}: {
	seconds: number;
	clip: ClipPin;
}) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isSafeInteger(clip.frames) ||
		clip.frames < 1 ||
		!(clip.fps > 0 && Number.isFinite(clip.fps))
	)
		throw new RangeError("Invalid mask video timing.");
	// VideoAnimSeq presents the preceding decoded frame and excludes a sample exactly on the seek boundary.
	const position = (seconds * clip.fps) % clip.frames;
	return Math.max(0, Math.ceil(position) - 2);
}

export async function openMaskWorker<
	Material extends { textures: readonly object[] },
>({
	profile,
	...settings
}: Layer & {
	profile: MaskProfile;
	material: Material;
}) {
	const { clip } = profile;
	if (!clip) return openFrameWorker(settings);
	const video = await openLayerClips({
		profile,
		clips: [clip],
		signal: settings.signal,
	});
	try {
		const worker = openFrameWorker({
			...settings,
			signal: video.signal,
			material: {
				...settings.material,
				textures: [...settings.material.textures, ...video.textures],
			},
			async prepare(frame) {
				const layers = await settings.prepare(frame);
				const frameIndex = maskClipIndex({ seconds: frame.seconds, clip });
				const update = await video.prepare({ indices: [frameIndex] });
				update.commit();
				return [
					...(Buffer.isBuffer(layers) ? [layers] : layers),
					...update.packets,
				];
			},
		});
		let closed: Promise<void> | undefined;
		return {
			draw: worker.draw,
			close() {
				closed ??= Promise.all([worker.close(), video.close()]).then(() => {});
				return closed;
			},
		};
	} catch (error) {
		await video.close();
		throw error;
	}
}
