const collageSize = 36;

// camera-collage.hpp consumes one draw per comparison, then one depth per
// tile. A normal Array.sort uses a different comparison order across engines.
function collageDrawCount({ draws }: { draws: readonly number[] }) {
	let used = 0;
	function before({ a, b }: { a: number; b: number }) {
		const draw = draws[used++];
		if (draw === undefined) throw new Error("Missing camera layout draw.");
		return draw === 0.5 ? a < b : draw < 0.5;
	}
	function insertionSort({ tiles }: { tiles: number[] }) {
		for (let i = 1; i < tiles.length; i++) {
			let j = i;
			while (j > 0 && !before({ a: tiles[j - 1], b: tiles[j] })) {
				[tiles[j - 1], tiles[j]] = [tiles[j], tiles[j - 1]];
				j--;
			}
		}
	}

	function choosePivot({ tiles }: { tiles: number[] }) {
		const step = Math.floor(tiles.length / 4);
		const a = step,
			b = 2 * step,
			c = 3 * step;
		const first = before({ a: tiles[a], b: tiles[b] });
		let pivot = b;
		if (first !== before({ a: tiles[b], b: tiles[c] }))
			pivot = before({ a: tiles[a], b: tiles[c] }) === first ? c : a;
		return pivot;
	}

	function partitionAroundPivot({ tiles }: { tiles: number[] }) {
		const pivot = choosePivot({ tiles });
		[tiles[0], tiles[pivot]] = [tiles[pivot], tiles[0]];
		let left = 1,
			right = tiles.length - 1;
		while (left <= right) {
			if (before({ a: tiles[0], b: tiles[left] })) {
				while (left < right && before({ a: tiles[0], b: tiles[right] }))
					right--;
				if (left === right) break;
				[tiles[left], tiles[right]] = [tiles[right], tiles[left]];
				right--;
			}
			left++;
		}
		tiles[0] = tiles[left - 1];
		return left;
	}

	function partition({ tiles }: { tiles: number[] }): void {
		if (tiles.length <= 6) {
			insertionSort({ tiles });
			return;
		}
		const left = partitionAroundPivot({ tiles });
		const low = tiles.slice(0, left - 1);
		const high = tiles.slice(left);
		// The smaller side consumes its draws first, with left winning ties.
		if (low.length <= high.length) {
			partition({ tiles: low });
			partition({ tiles: high });
		} else {
			partition({ tiles: high });
			partition({ tiles: low });
		}
	}
	partition({ tiles: Array.from({ length: collageSize }, (_, i) => i) });
	return used + collageSize;
}

function flashDrawCount({
	frames,
	tweenClock,
}: {
	frames: number;
	tweenClock?: string;
}) {
	if (!Number.isInteger(frames) || frames < 2 || frames > 1200)
		throw new Error("Invalid camera replay window.");
	// renderCut holds the final frame of odd windows. No callback runs on
	// either held endpoint, and a delayed registration can skip individual draws.
	const intervals = 2 * Math.floor(frames / 2);
	const starts = [0.001, 0.002, 0.003, 0.004, 0.005];
	for (const change of tweenClock?.split(",") ?? []) {
		const [track, time] = change.split(":").map(Number);
		starts[track] = time;
	}
	for (let i = 1; i < starts.length; i++) {
		if (starts[i] < 1) starts[i] = starts[i - 1] + 0.001;
	}
	if (starts[3] <= 2) return 2 * (intervals - 1);
	let draws = 0;
	for (let i = 1; i < intervals; i++) {
		const ms = Math.round((i / intervals) * 1e6) * 0.002;
		const flash = ms <= 210 ? 2.12 : ms >= 300 ? 102 : ms - 200;
		const motion = ms <= 410 ? 2 : ms - 400;
		if (flash >= starts[0]) draws++;
		if (motion >= starts[3]) draws++;
	}
	return draws;
}

export function requireCameraDrawCount({
	id,
	draws,
	tweenClock,
	frames,
}: {
	id: string;
	draws: readonly number[];
	tweenClock?: string;
	frames?: number;
}) {
	let expected: number;
	switch (id) {
		case "camera-screen-spin":
			expected = 96;
			break;
		case "camera-tile-rise":
			expected = 102;
			break;
		case "camera-space-collage":
			expected = collageDrawCount({ draws });
			break;
		case "camera-flash-fall":
			if (frames === undefined) return;
			expected = flashDrawCount({ frames, tweenClock });
			break;
		default:
			throw new Error("This transition does not support --layout-draws.");
	}
	if (draws.length !== expected) {
		const advice =
			id === "camera-flash-fall"
				? " Record the layout at the target duration and frame rate, or use a seed."
				: " Replay the complete recording.";
		throw new Error(
			`Wrong number of camera layout draws for ${id}: expected ${expected}, got ${draws.length}.${advice}`
		);
	}
}
