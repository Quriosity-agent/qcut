// Darwin Lua draws from a shared Park–Miller stream. Use a local stream per
// effect so seeking, previewing and exporting cannot change each other's colors.
const modulus = 2147483647;
const multiplier = 16807;

export function luaShufflePositions({
	length,
	skip = 0,
}: {
	length: number;
	skip?: number;
}) {
	if (!Number.isSafeInteger(length) || length < 0 || length > 65536)
		throw new RangeError("Invalid effect shuffle length.");
	const random = luaRandom({ skip });
	const order = Array.from({ length }, (_, i) => i);
	// Amaz.Vector draws integer remainders in descending Fisher-Yates order.
	for (let i = length - 1; i > 0; i--) {
		const j = Math.round(random() * modulus) % (i + 1);
		[order[i], order[j]] = [order[j], order[i]];
	}
	const positions = new Array<number>(length);
	for (const [slot, index] of order.entries()) positions[index] = slot;
	return positions;
}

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
