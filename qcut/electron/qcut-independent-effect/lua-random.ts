// Darwin Lua draws from a shared Park–Miller stream. Use a local stream per
// effect so seeking, previewing and exporting cannot change each other's colors.
const modulus = 2147483647;
const multiplier = 16807;

export function luaRandom({
	seed = 1,
	skip = 0,
}: {
	seed?: number;
	skip?: number;
} = {}) {
	if (!Number.isSafeInteger(skip) || skip < 0 || !Number.isSafeInteger(seed))
		throw new RangeError("Invalid effect random stream position.");
	let state = seed % modulus;
	if (skip > 0) {
		const mod = BigInt(modulus);
		let start = BigInt(state),
			power = BigInt(multiplier);
		for (
			let remaining = skip;
			remaining > 0;
			remaining = Math.floor(remaining / 2)
		) {
			if (remaining % 2) start = (start * power) % mod;
			power = (power * power) % mod;
		}
		state = Number(start);
	}
	return () => {
		state = (state * multiplier) % modulus;
		return state / modulus;
	};
}
