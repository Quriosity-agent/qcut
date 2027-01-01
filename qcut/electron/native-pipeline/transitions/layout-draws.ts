// Two draws per frame, at most five seconds of 240 fps.
const maxDraws = 2400;
const decimal = /^0(?:\.\d+)?(?:[eE]-?\d+)?$|^[1-9](?:\.\d+)?[eE]-\d+$/;

export function parseLayoutDraws({ value }: { value: unknown }) {
	if (typeof value !== "string" || value.length > maxDraws * 25)
		throw new Error("Invalid --layout-draws sequence.");
	const fields = value.split(",");
	if (fields.length > maxDraws)
		throw new Error("Too many --layout-draws values.");
	return fields.map((field) => {
		const draw = Number(field);
		if (field.length > 24 || !decimal.test(field) || !(draw >= 0 && draw < 1))
			throw new Error(
				"--layout-draws expects comma-separated numbers in [0, 1)."
			);
		return draw;
	});
}

export function validateLayoutDraws({ draws }: { draws: readonly number[] }) {
	if (!Array.isArray(draws) || !draws.length || draws.length > maxDraws)
		throw new Error("Invalid camera layout draw count.");
	for (const draw of draws) {
		if (!Number.isFinite(draw) || draw < 0 || draw >= 1)
			throw new Error("Invalid camera layout draw.");
	}
}

export function encodeLayoutDraws({ draws }: { draws: readonly number[] }) {
	validateLayoutDraws({ draws });
	const bytes = Buffer.alloc(draws.length * 8);
	for (const [index, draw] of draws.entries()) {
		bytes.writeDoubleBE(draw, index * 8);
	}
	return bytes.toString("hex");
}
