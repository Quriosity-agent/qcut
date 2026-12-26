"""Ten-sample, float32 association of candidate joints with effect skeletons."""
import numpy as np

from body_skeleton_kernels import LIMB_JOINTS, PAF_CHANNELS


_STEPS = (np.arange(10, dtype=np.float32) * np.float32(1 / 9)).astype(np.float64)
_CHANNELS = np.asarray(PAF_CHANNELS, dtype=np.intp)


def _norm(vector):
    return np.sqrt(np.maximum((vector * vector).sum(axis=-1), np.float32(1e-9)))


def _score(*, coordinates, fields, pairs):
    kinds, first, last = pairs.T
    start = coordinates[first]
    delta = coordinates[last] - start
    # Truncate after single rounding. Rounding the multiply separately can shift a sample.
    locations = (start[:, None, :] + _STEPS[None, :, None] * delta[:, None, :]).astype(np.float32)
    x, y = (locations.astype(np.intp) // 4).transpose(2, 0, 1)
    flow = fields[y[:, :, None], x[:, :, None], _CHANNELS[kinds, None, :]].astype(np.float32) / 128
    length = _norm(delta)
    dot = (flow * delta[:, None, :]).sum(axis=-1) / (_norm(flow) * length[:, None])
    average = np.add.accumulate(dot, axis=1)[:, -1] * np.float32(.1)
    penalty = np.minimum(0., (fields.shape[0] * 2) / np.maximum(length, .1) - 1.)
    return np.where((dot > .05).sum(axis=1) >= 9, average + penalty, 0.)


def _finish_order(rows):
    """A partition with no swaps first tries eight out-of-place inserts."""
    if len(rows) < 6:
        rows.sort(key=lambda r: -r[2])
        return True
    rows[:3] = sorted(rows[:3], key=lambda r: -r[2])
    moves = 0
    for i in range(3, len(rows)):
        if rows[i][2] <= rows[i - 1][2]:
            continue
        row, j = rows[i], i
        while j and row[2] > rows[j - 1][2]:
            rows[j] = rows[j - 1]
            j -= 1
        rows[j] = row
        moves += 1
        if moves == 8:
            return i + 1 == len(rows)
    return True


def _score_order(entries, depth=0, ceiling=None):
    # The native partition swaps matter when different people share equal-score joints.
    n = len(entries)
    if n < 24 or depth >= 32:
        return sorted(entries, key=lambda row: -row[2])

    def median(i, j, k):
        group = entries[i], entries[j], entries[k]
        entries[i], entries[j], entries[k] = sorted(group, key=lambda row: -row[2])

    middle = n // 2
    if n > 128:
        median(0, middle, -1)
        median(1, middle - 1, -2)
        median(2, middle + 1, -3)
        median(middle - 1, middle, middle + 1)
        entries[0], entries[middle] = entries[middle], entries[0]
    else:
        median(middle, 0, -1)
    pivot = entries[0][2]
    equal_left = ceiling == pivot
    swapped = False
    i, j = 1, n - 1
    while True:
        while i < n and (entries[i][2] > pivot or (equal_left and entries[i][2] == pivot)):
            i += 1
        while j > 0 and (entries[j][2] < pivot or (not equal_left and entries[j][2] == pivot)):
            j -= 1
        if i >= j:
            break
        swapped = True
        entries[i], entries[j] = entries[j], entries[i]
        i += 1
        j -= 1
    entries[0], entries[i - 1] = entries[i - 1], entries[0]
    left, right = entries[:i - 1], entries[i:]
    early = not equal_left and not swapped and _finish_order(left)
    if not equal_left and not early:
        left = _score_order(left, depth + 1, ceiling)
    if equal_left or swapped or not _finish_order(right):
        bound = None if ceiling is None and early else pivot
        right = _score_order(right, depth + 1, bound)
    return left + [entries[i - 1]] + right


def candidate_limbs(*, fields, xy, indices):
    result = [[] for _ in LIMB_JOINTS]
    pairs = [(i, a, b) for i, (j, k) in enumerate(LIMB_JOINTS)
             for a in indices[j] for b in indices[k]]
    if not pairs:
        return result
    points = np.asarray(xy, dtype=np.float32)
    scores = _score(coordinates=points, fields=fields[0], pairs=np.asarray(pairs, np.intp))
    for (i, a, b), score in zip(pairs, scores.tolist()):
        if score > 0:
            result[i].append([a, b, score])
    return [_score_order(entries) for entries in result]
