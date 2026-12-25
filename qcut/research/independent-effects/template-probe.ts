// bun research/independent-effects/template-probe.ts timeline.json [data.json base.rgba slot0.rgba ... slot3.rgba]
import { readFileSync } from "node:fs";
import { z } from "zod";
import { createCubeProjection } from "../../electron/qcut-independent-effect/cube-projection.js";
import { compositeCube } from "../../electron/qcut-independent-effect/cube-raster.js";
import { planMultiInput } from "../../electron/qcut-independent-effect/multi-input-plan.js";

const integer = z.number().int().safe();
const span = z.object({
	seqIn: integer,
	seqOut: integer,
	layer: integer,
	visible: z.boolean().optional(),
});
const size = z.object({
	width: integer.positive(),
	height: integer.positive(),
});
const timeline = z.object({
	effect: span.extend({
		effectId: z.string(),
		packageHash: z.string(),
		instance: integer.nonnegative(),
		parentId: z.string().min(1).optional(),
		controls: z.record(z.string(), z.number().finite()).optional(),
	}),
	clips: z.array(
		span.extend({
			id: z.string().min(1),
			kind: z.enum([
				"video",
				"videoAudio",
				"image",
				"sequence",
				"audio",
				"effect",
			]),
			trimIn: integer,
			trimOut: integer,
		})
	),
	timeUs: integer,
	output: size.optional(),
	textures: z.array(size).length(4).optional(),
});

function loadJson({ file }: { file: string }): unknown {
	return JSON.parse(readFileSync(file, "utf8"));
}

function probe({ args }: { args: string[] }) {
	if (args.length !== 1 && args.length !== 7)
		throw new Error(
			"Expected a timeline or a timeline, cube JSON, background and four RGBA frames"
		);
	const [file, scene, background, ...inputs] = args;
	const { effect, clips, timeUs, output, textures } = timeline.parse(
		loadJson({ file })
	);
	const plan = planMultiInput({ effect, clips });
	const sample = plan.sample({ timeUs });
	if (args.length === 1) {
		process.stdout.write(
			JSON.stringify({ ...plan, ...sample }, null, 2) + "\n"
		);
		return;
	}
	if (
		effect.effectId !== "7649657765509467416" ||
		!output ||
		!textures ||
		sample.inputs.length !== 4 ||
		sample.inputs.includes(null)
	)
		throw new Error(
			"Cube rendering requires an active four-slot timeline and frame dimensions"
		);
	const project = createCubeProjection({ data: loadJson({ file: scene }) });
	const faces = project({
		...output,
		speed: plan.speed,
		seconds: (timeUs - effect.seqIn) / 1_000_000,
	});
	// Frames are already decoded at the requested source trims. Keep the original background separate.
	const rgba = compositeCube({
		background: { ...output, rgba: readFileSync(background) },
		slots: inputs.map((input, i) => ({
			...textures[i],
			rgba: readFileSync(input),
		})),
		faces,
	});
	process.stdout.write(rgba);
}
probe({ args: process.argv.slice(2) });
