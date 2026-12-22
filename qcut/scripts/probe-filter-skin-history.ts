import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { inspectJianyingFilterLocalRuntime } from "../electron/jianying-filter-local-runtime/runtime-discovery.js";
import { HYBRID_DUAL_PROFILES } from "../electron/qcut-independent-filter/graph-profiles-dual.js";
import { encodeSkinMask } from "../electron/qcut-independent-filter/skin-mask-source.js";
import { loadHybridMotionFixture } from "./jianying-filter-parity/hybrid-motion-fixture.js";
import { createHybridNativeReference } from "./jianying-filter-parity/hybrid-reference.js";
import {
	measureInOrder,
	skinProbeSchedules,
} from "./jianying-filter-parity/skin-probe-schedule.js";

const { values } = parseArgs({
	options: {
		video: { type: "string" },
		output: { type: "string" },
		ids: { type: "string" },
		"start-frame": { type: "string" },
	},
});
if (!values.video || !values.output || !values.ids)
	throw new Error("--video, --output and --ids required.");
const ids = new Set(values.ids.split(","));
const profiles = HYBRID_DUAL_PROFILES.filter((p) => ids.has(p.resourceId));
if (profiles.length !== ids.size) throw new Error("Unknown dual LUT profile.");
const output = resolve(values.output);
const runtime = await inspectJianyingFilterLocalRuntime();
if (!runtime.status.offlineReady)
	throw new Error("A private native reference is required.");
const { width, height, frames, sourceSha256, startFrame, fps } =
	await loadHybridMotionFixture({
		source: values.video,
		startFrame: Number(values["start-frame"] ?? 60),
	});
const digest = ({ bytes }: { bytes: Uint8Array }) =>
	createHash("sha256").update(bytes).digest("hex");
const inputs = frames.map(({ rgba }) => digest({ bytes: rgba }));
const schedules = skinProbeSchedules({ times: frames.map((f) => f.time) });
await mkdir(output, { recursive: true });

const results = await measureInOrder({
	items: profiles,
	async measure({ item: profile }) {
		const records = await measureInOrder({
			items: schedules,
			async measure({ item: schedule }) {
				// Deliberately keep one raw host across PTS changes. The editor separately
				// owns resets when a source changes or the timeline seeks backward.
				const session = await createHybridNativeReference({
					profile,
					runtime,
					width,
					height,
					intensity: 100,
					bootstrapRgba: frames[0].rgba,
				});
				try {
					const observations = await measureInOrder({
						items: schedule.frames,
						async measure({ item: { index, time }, index: step }) {
							if (step === 1 && schedule.delayMs) await wait(schedule.delayMs);
							const rendered = await session.render({
								rgba: frames[index].rgba,
								timestampSeconds: time,
							});
							if (!rendered.mask)
								throw new Error("Missing reference skin mask.");
							return {
								index,
								time,
								mask: digest({
									bytes: encodeSkinMask({ mask: rendered.mask }),
								}),
								rgb: digest({ bytes: rendered.rgba }),
							};
						},
					});
					return { name: schedule.name, observations };
				} finally {
					await session.dispose();
				}
			},
		});
		const baseline = records[0].observations;
		const probes = records.map(({ name, observations }) => ({
			name,
			observations,
			changedMasks: observations
				.filter((o) => baseline[o.index].mask !== o.mask)
				.map((o) => o.index),
			changedImages: observations
				.filter((o) => baseline[o.index].rgb !== o.rgb)
				.map((o) => o.index),
		}));
		const result = {
			resourceId: profile.resourceId,
			title: profile.title,
			version: profile.version,
			sourceSha256,
			startFrame,
			width,
			height,
			fps,
			inputs,
			probes,
		};
		await writeFile(
			join(output, profile.resourceId + ".json"),
			JSON.stringify(result, null, 2)
		);
		return {
			title: result.title,
			probes: probes.map(({ name, changedMasks, changedImages }) => ({
				name,
				changedMasks,
				changedImages,
			})),
		};
	},
});
console.log(JSON.stringify(results, null, 2));
