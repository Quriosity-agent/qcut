import type { CLIRunOptions } from "./cli-runner/types.js";

export const EFFECT_LAB_PARSE_OPTIONS = {
	effect: { type: "string" },
	"installed-only": { type: "boolean", default: false },
	"supported-only": { type: "boolean", default: false },
	adjust: { type: "string", multiple: true },
	"effect-input": { type: "string", multiple: true },
} as const;

export function readEffectLabOptions({
	values,
}: {
	values: Record<string, unknown>;
}): Pick<
	CLIRunOptions,
	| "effect"
	| "installedOnly"
	| "supportedOnly"
	| "effectAdjustments"
	| "effectInputs"
> {
	return {
		effect: values.effect as string | undefined,
		installedOnly: (values["installed-only"] as boolean) ?? false,
		supportedOnly: (values["supported-only"] as boolean) ?? false,
		effectAdjustments: values.adjust as string[] | undefined,
		effectInputs: values["effect-input"] as string[] | undefined,
	};
}
