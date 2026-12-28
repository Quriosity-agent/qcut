// Sparse inverse search for the native portrait pyramid. The Python worker owns
// grayscale resampling, spatial gradients and variational refinement.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <vector>

namespace {
constexpr int patch = 8;
constexpr int stride = 4;
constexpr int border = 16;
constexpr int area = patch * patch;

struct Motion {
    float x, y;
};
static_assert(sizeof(Motion) == sizeof(float) * 2);

struct Level {
    int width, height;
    const uint8_t *pixels;
    const uint8_t *padded;
    const int16_t *gx;
    const int16_t *gy;
    const Motion *seed;
    const Motion *prior;
    int pitch() const { return width + 2 * border; }
};

struct Window {
    int x, y;
    float gray[area], gx[area], gy[area];
    float xx, xy, yy, sumX = 0, sumY = 0;

    Window(const Level &level, int column, int row) : x(column * stride), y(row * stride) {
        float a = 0, b = 0, c = 0;
        for (int k = 0; k < area; ++k) {
            const int i = (y + k / patch) * level.width + x + k % patch;
            gray[k] = level.pixels[i];
            gx[k] = level.gx[i];
            gy[k] = level.gy[i];
            sumX += gx[k];
            sumY += gy[k];
            a += gx[k] * gx[k];
            b += gx[k] * gy[k];
            c += gy[k] * gy[k];
        }
        const float det = a * c - b * b;
        const float divisor = std::abs(det) < .001f ? .001f : det;
        xx = c / divisor;
        xy = -b / divisor;
        yy = a / divisor;
    }

    // Compute the mean-normalized residual and, when refining, its displacement.
    float residual(const Level &level, Motion delta, Motion *update = nullptr) const {
        const float u = std::clamp(x + delta.x + border, float(border - patch + 1),
                                   float(level.width + border - 1));
        const float v = std::clamp(y + delta.y + border, float(border - patch + 1),
                                   float(level.height + border - 1));
        const int left = int(u), top = int(v);
        const float fx = u - left, fy = v - top;
        const float a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
        float total[4] = {}, loss[4] = {}, ux[4] = {}, uy[4] = {};
        for (int j = 0; j < patch; ++j) {
            const auto *sample = level.padded + (top + j) * level.pitch() + left;
            const auto *next = sample + level.pitch();
            for (int i = 0; i < patch; ++i) {
                const int k = j * patch + i;
                const float error =
                    a * sample[i] + b * sample[i + 1] + c * next[i] + d * next[i + 1] - gray[k];
                total[i % 4] += error;
                loss[i % 4] += error * error;
                if (update) {
                    ux[i % 4] += error * gx[k];
                    uy[i % 4] += error * gy[k];
                }
            }
        }
        auto reduce = [](const float *a) { return (a[0] + a[1]) + (a[2] + a[3]); };
        const float sum = reduce(total), energy = reduce(loss);
        if (update) {
            float rx = reduce(ux), ry = reduce(uy);
            rx -= sumX * (sum / area);
            ry -= sumY * (sum / area);
            *update = {xx * rx + xy * ry, xy * rx + yy * ry};
        }
        return energy - sum * sum / area;
    }

    Motion refine(const Level &level, Motion start) const {
        Motion delta = start;
        float last = std::numeric_limits<float>::infinity();
        for (int k = 0; k < 8; ++k) {
            Motion shift;
            const float error = residual(level, delta, &shift);
            delta.x -= shift.x;
            delta.y -= shift.y;
            if (error >= last)
                break;
            last = error;
        }
        const float dx = delta.x - start.x, dy = delta.y - start.y;
        return dx * dx + dy * dy > area ? start : delta;
    }
};

void search(const Level &level, int cols, int rows, Motion *motion) {
    // Only the top and bottom neighbours within the same search band propagate.
    const int band = (rows + 7) / 8;
    for (int first = 0; first < rows; first += band) {
        const int end = std::min(first + band, rows);
        for (const int direction : {1, -1}) {
            for (int k = 0; k < (end - first) * cols; ++k) {
                const int index = direction > 0 ? first * cols + k : end * cols - 1 - k;
                const Window window(level, index % cols, index / cols);
                const int center = (window.y + patch / 2) * level.width + window.x + patch / 2;
                Motion best = direction > 0 ? level.seed[center] : motion[index];
                float minimum = window.residual(level, best);
                auto consider = [&](Motion candidate) {
                    const float loss = window.residual(level, candidate);
                    if (loss < minimum) {
                        best = candidate;
                        minimum = loss;
                    }
                };
                if (level.prior)
                    consider(level.prior[center]);
                if (k % cols)
                    consider(motion[index - direction]);
                if (k >= cols)
                    consider(motion[index - direction * cols]);
                motion[index] = window.refine(level, best);
            }
        }
    }
}

float weight(const Level &level, int x, int y, Motion movement) {
    const float u = std::clamp(x + movement.x, 0.f, level.width - 1.001f);
    const float v = std::clamp(y + movement.y, 0.f, level.height - 1.001f);
    const float fx = u - int(u), fy = v - int(v);
    const auto *top = level.padded + (int(v) + border) * level.pitch() + int(u) + border;
    const auto *bottom = top + level.pitch();
    const float color = fx * fy * bottom[1] + (1 - fx) * fy * bottom[0] + fx * (1 - fy) * top[1] +
                        (1 - fx) * (1 - fy) * top[0];
    return 1 / std::max(1.f, std::abs(color - level.pixels[y * level.width + x]));
}

void interpolate(const Level &level, int cols, int rows, const Motion *motion, Motion *result) {
    for (int y = 0; y < level.height; ++y) {
        for (int x = 0; x < level.width; ++x) {
            float total = 0, dx = 0, dy = 0;
            for (int v = std::max(y / stride - 1, 0); v <= std::min(rows - 1, y / stride); ++v) {
                for (int u = std::max(x / stride - 1, 0); u <= std::min(cols - 1, x / stride); ++u) {
                    const Motion delta = motion[v * cols + u];
                    const float w = weight(level, x, y, delta);
                    total += w;
                    dx += w * delta.x;
                    dy += w * delta.y;
                }
            }
            result[y * level.width + x] = {dx / total, dy / total};
        }
    }
}

bool bounded(const Motion *data, int count) {
    for (int i = 0; i < count; ++i) {
        if (!(std::abs(data[i].x) <= 4096.f && std::abs(data[i].y) <= 4096.f))
            return false;
    }
    return true;
}
} // namespace

#if defined(_WIN32)
#define QCUT_EXPORT __declspec(dllexport)
#else
#define QCUT_EXPORT __attribute__((visibility("default")))
#endif

extern "C" QCUT_EXPORT int qcut_effect_dis_level_v1(int width, int height, const uint8_t *pixels,
                                                    const uint8_t *padded, const int16_t *gx,
                                                    const int16_t *gy, const Motion *seed,
                                                    Motion *result, const Motion *prior) noexcept {
    if (width < patch || height < patch || width > 128 || height > 128 || width % stride ||
        height % stride || !pixels || !padded || !gx || !gy || !seed || !result)
        return 0;
    if (!bounded(seed, width * height) || (prior && !bounded(prior, width * height)))
        return 0;
    try {
        const Level level{width, height, pixels, padded, gx, gy, seed, prior};
        const int cols = (width - patch) / stride + 1, rows = (height - patch) / stride + 1;
        std::vector<Motion> motion(cols * rows);
        search(level, cols, rows, motion.data());
        interpolate(level, cols, rows, motion.data(), result);
        return 1;
    } catch (...) {
        return 0;
    }
}
