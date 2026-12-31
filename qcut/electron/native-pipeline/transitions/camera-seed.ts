export function requireLayoutSeed({ value }: { value: unknown }): number {
	if (
		typeof value !== "number" ||
		!Number.isSafeInteger(value) ||
		value < 0 ||
		value > 0xffffffff
	) {
		throw new Error(
			"Camera layout seed must be an integer from 0 to 4294967295."
		);
	}
	return value;
}

export function parseLayoutSeed({ value }: { value: unknown }) {
	if (typeof value !== "string" || !/^\d+$/.test(value))
		throw new Error("--seed expects an unsigned decimal integer.");
	return requireLayoutSeed({ value: Number(value) });
}
