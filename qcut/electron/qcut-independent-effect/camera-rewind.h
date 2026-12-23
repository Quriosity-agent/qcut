#pragma once
#include "camera-lens.h"

namespace camera {
inline float jitter(float x, float y) {
#pragma clang fp contract(off)
    float a = x * 13.517f, b = y * 13.517f;
    float p = a - std::floor(a), q = b - std::floor(b);
    float c = p * (q + 22.541f) + double(q) * (p + 22.541f);
    float z = ((p + c) + (q + c)) * (q + c);
    return z - std::floor(z);
}

inline void rewindFrame(const Pixel *src, Pixel *dst, int w, int h,
                        const float *cols, const float *rows, const double *poses) {
    dispatch_apply(w, DISPATCH_APPLY_AUTO, ^(size_t col) {
#pragma clang fp contract(off)
        const double x = cols[col];
        double dx[6], u[6], v[6];
        for (int k = 0; k < 6; ++k) {
            const double *z = poses + 5*k;
            dx[k] = (x - z[0]) / (z[3] + (x - 0.5)*z[4]);
            u[k] = dx[k]/z[2] + 0.5;
        }
        for (int j = 0; j < h; ++j) {
            const double y = rows[j];
            for (int k = 0; k < 6; ++k) {
                const double *z = poses + 5*k;
                v[k] = (y - z[1] - (y - 0.5)*z[4]*dx[k]) / z[2] + 0.5;
            }
            const int p = j*w + int(col);
            double rgb[3] = {};
            for (int k = 0; k < 24; ++k) {
                double pos = 5 * (k/23. + (jitter(k + x, k*y) - 0.5)/24);
                int ix = std::clamp(int(pos), 0, 4);
                double ox = u[ix] + (pos - ix) * (u[ix+1] - u[ix]);
                double oy = v[ix] + (pos - ix) * (v[ix+1] - v[ix]);
                if (!(ox >= 0 && ox <= 1 && oy >= 0 && oy <= 1)) {
                    for (int c = 0; c < 3; ++c) rgb[c] += src[p][c];
                    continue;
                }
                double rx = std::clamp(std::floor((ox*w - .5)*256 + .5)/256, 0., w-1.);
                double ry = std::clamp(std::floor(((1-oy)*h - .5)*256 + .5)/256, 0., h-1.);
                int a = int(ry)*w + int(rx);
                int b = a + (int(rx) + 1 < w ? 1 : 0);
                int stride = int(ry) + 1 < h ? w : 0;
                float fx = float(rx - int(rx)), fy = float(ry - int(ry));
                Color upper = read(src, a), lower = read(src, a + stride);
                upper += (read(src, b) - upper)*fx;
                lower += (read(src, b + stride) - lower)*fx;
                Color v = upper + (lower - upper)*fy;
                for (int c = 0; c < 3; ++c) rgb[c] += v[c];
            }
            dst[p] = Pixel{byte(rgb[0]/24), byte(rgb[1]/24), byte(rgb[2]/24), src[p][3]};
        }
    });
}
}
