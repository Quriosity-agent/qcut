#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <dispatch/dispatch.h>

namespace camera {
using Pixel = uint8_t __attribute__((ext_vector_type(4)));
using Color = float __attribute__((ext_vector_type(4)));

inline Color read(const Pixel *image, int position) {
    return __builtin_convertvector(image[position], Color);
}

inline uint8_t byte(double value) {
    return uint8_t(std::clamp(std::nearbyint(value), 0., 255.));
}

struct Tap {
    int left, top;
    float fx, fy;
    double weight;
};

struct LensPass {
    std::array<Tap, 120> taps;
    int count = 0;
};

struct Lens {
    LensPass passes[3];
    int size = 0;
    double sum = 0, intensity = 0;
    const double *weights = nullptr;

    bool prepare(const double *data, int count, bool bubble) {
        if (count < 3) return false;
        intensity = data[0];
        sum = data[1];
        if (intensity < 0 || intensity > 5 || sum <= 0 ||
            data[2] < 1 || data[2] > 128 || data[2] > count - 3) return false;
        size = int(data[2]);
        weights = data + 3;
        int cursor = 3 + size;
        for (int i = 0; i < (bubble ? 1 : 3); ++i) {
            if (cursor >= count || data[cursor] < 1 || data[cursor] > 120) return false;
            auto &pass = passes[i];
            pass.count = int(data[cursor++]);
            if (count - cursor < pass.count * 5) return false;
            for (int j = 0; j < pass.count; ++j, cursor += 5) {
                const double *p = data + cursor;
                if (std::abs(p[0]) > 4096 || std::abs(p[1]) > 4096 ||
                    p[2] < 0 || p[2] > 1 || p[3] < 0 || p[3] > 1 ||
                    p[4] <= 0 || p[4] > 1) return false;
                pass.taps[j] = {int(p[0]), int(p[1]), float(p[2]), float(p[3]), p[4]};
            }
        }
        return cursor == count;
    }

    // The 1/256 texel quantization makes both bilinear axes exact in binary32.
    void filter(const Pixel *src, Pixel *dst, int w, int h, bool horizontal) const {
        const int stride = horizontal ? 1 : w;
        const int length = horizontal ? w : h;
        dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
            for (int x = 0; x < w; ++x) {
                int t = horizontal ? x : int(row), p = int(row) * w + x;
                Color value = read(src, p) * float(weights[0]);
                for (int k = 1; k < size; ++k) {
                    int a = p - std::min(k, t) * stride;
                    int b = p + std::min(k, length - t - 1) * stride;
                    value += float(weights[k]) * (read(src, a) + read(src, b));
                }
                dst[p] = Pixel{byte(value[0]/sum), byte(value[1]/sum), byte(value[2]/sum), src[p][3]};
            }
        });
    }

    template<bool bubble>
    void sample(const Pixel *src, Pixel *dst, int w, int h, const LensPass &pass, const float *lut) const {
        const Tap *taps = pass.taps.data();
        const int n = pass.count;
        dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
            std::array<int, 120> near, far;
            for (int k = 0; k < n; ++k) {
                int y = int(row) + taps[k].top;
                near[k] = w * std::clamp(y, 0, h - 1);
                far[k] = w * std::clamp(y + 1, 0, h - 1);
            }
            for (int x = 0; x < w; ++x) {
                Color primary = {}, secondary = {};
                for (int k = 0; k < n; ++k) {
                    const auto &t = taps[k];
                    int a = std::clamp(x + t.left, 0, w - 1);
                    int b = std::clamp(x + t.left + 1, 0, w - 1);
                    Color v = read(src, near[k] + a);
                    v += (read(src, near[k] + b) - v) * t.fx;
                    if (t.fy) {
                        Color u = read(src, far[k] + a);
                        u += (read(src, far[k] + b) - u) * t.fx;
                        v += (u - v) * t.fy;
                    }
                    if constexpr (bubble) {
                        for (int c = 0; c < 3; ++c) {
                            // Match the portable path rounding only the running sums to binary32.
                            double scale = t.weight * lut[int(v[c]*128 + 0.5)];
                            primary[c] += scale * v[c];
                            secondary[c] += scale;
                        }
                    } else {
                        primary += v;
                        secondary = __builtin_elementwise_max(secondary, v);
                    }
                }
                const int p = int(row)*w + x;
                Pixel color = src[p];
                for (int c = 0; c < 3; ++c) {
                    if constexpr (bubble) {
                        color[c] = byte(double(primary[c]) / secondary[c]);
                    } else {
                        double mean = double(primary[c]) / n;
                        color[c] = byte(mean + (secondary[c] - mean) * std::min(1., mean*intensity/255));
                    }
                }
                dst[p] = color;
            }
        });
    }

    void draw(Pixel *input, Pixel *output, int w, int h, const float *lut) const {
        if (lut) {
            filter(input, output, w, h, true);
            filter(output, input, w, h, false);
            sample<true>(input, output, w, h, passes[0], lut);
        } else {
            sample<false>(input, output, w, h, passes[0], nullptr);
            sample<false>(output, input, w, h, passes[1], nullptr);
            sample<false>(input, output, w, h, passes[2], nullptr);
            filter(output, input, w, h, true);
            filter(input, output, w, h, false);
        }
    }
};
}
