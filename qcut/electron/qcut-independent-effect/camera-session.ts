import type { independentEffectProfile } from "./profiles.js";
import { brightness, lensPlan, type LensKind } from "./lens.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { rewindPlan } from "./rewind.js";

import { pushEnvelope } from "./travel-push.js";
import { rampPoses } from "./travel-ramp.js";
import { interpolatedAxis } from "./raster.js";

export function cameraWorkerKind({
	profile,
}: {
	profile: ReturnType<typeof independentEffectProfile>;
}) {
	if (process.platform !== "darwin") return;
	if (profile.family === "lens") return profile.kind;
	if (profile.family === "sweep" && profile.kind === "rewind-view")
		return profile.kind;
	if (
		profile.family === "travel" &&
		(profile.kind === "ramp-view" || profile.kind === "radial-push")
	)
		return profile.kind;
}

type Settings = {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	kind: LensKind | "rewind-view" | "ramp-view" | "radial-push";
	signal: AbortSignal;
};
function packet({ fields }: { fields: number[] }) {
	const block = Buffer.allocUnsafe(4 + fields.length * 8);
	block.writeUInt32LE(fields.length);
	for (const [index, field] of fields.entries())
		block.writeDoubleLE(field, 4 + index * 8);
	return block;
}
function cameraPlan({ width, height, kind, values }: Settings) {
	if (kind === "ramp-view" || kind === "radial-push") {
		const cols = interpolatedAxis({ length: width, other: height }),
			rows = interpolatedAxis({ length: height, other: width, invert: true });
		const speed = 0.5 + 1.5 * (values[0] ?? 1 / 3);
		return {
			pixels: [Buffer.from(cols.buffer), Buffer.from(rows.buffer)],
			prepare: ({ seconds }: { seconds: number }) => {
				if (!Number.isFinite(seconds) || seconds < 0)
					throw new RangeError("Invalid camera effect frame.");
				const time = ((Math.round(seconds * 1e6) / 1e6) * speed) % 3;
				if (kind === "radial-push") {
					const { scale, amount } = pushEnvelope({ time });
					return packet({ fields: [scale, amount] });
				}
				return packet({
					fields: rampPoses({ time }).flatMap(({ y, s, c }) => [y, s, c]),
				});
			},
		};
	}
	if (kind === "rewind-view") {
		const { cols, rows, poses } = rewindPlan({ width, height, values });
		return {
			pixels: [Buffer.from(cols.buffer), Buffer.from(rows.buffer)],
			prepare: ({ seconds }: { seconds: number }) => {
				if (!Number.isFinite(seconds) || seconds < 0)
					throw new RangeError("Invalid camera effect frame.");
				return packet({
					fields: poses({ seconds }).flatMap(({ x, y, zoom, c, s }) => [
						x,
						y,
						zoom,
						c,
						s,
					]),
				});
			},
		};
	}
	const plan = lensPlan({ width, height, kind, values });
	return {
		pixels: kind === "bubble-lens" ? [Buffer.from(brightness.buffer)] : [],
		prepare: ({ seconds, duration }: { seconds: number; duration: number }) => {
			const frame = plan({ seconds, duration });
			if (!frame) return packet({ fields: [] });
			const { blur, intensity, passes } = frame;
			const fields = [
				intensity,
				blur.sum,
				blur.weights.length,
				...blur.weights,
			];
			for (const taps of passes) {
				fields.push(taps.length);
				for (const { left, top, fx, fy, weight } of taps)
					fields.push(left / 4, top, fx, fy, weight);
			}
			return packet({ fields });
		},
	};
}
export async function openCameraSession(settings: Settings) {
	const { width, height, kind, signal } = settings;
	signal.throwIfAborted();
	const file = await lumiBinary().catch(() => null);
	signal.throwIfAborted();
	if (!file) return null;
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: { camera: kind },
		...cameraPlan(settings),
	});
}
