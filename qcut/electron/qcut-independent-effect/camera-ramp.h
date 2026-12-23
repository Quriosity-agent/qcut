#pragma once
#include "camera-rewind.h"

namespace camera {
inline void rampFrame(const Pixel *src, Pixel *dst, Pixel *layer, int w, int h,
                      const float *cols, const float *rows, const double *poses) {
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double y = rows[row];
        for (int i = 0; i < w; ++i) {
            double x = cols[i], u[6], v[6];
            for (int k = 0; k < 6; ++k) {
                const double *z = poses + 3*k;
                u[k] = 0.5 + (x - 0.5)*z[2] - (y - z[0])*z[1]*h/w;
                v[k] = 0.5 + (x - 0.5)*z[1]*w/h + (y - z[0])*z[2];
            }
            double d = std::min(1., 5*std::hypot(u[5]-u[0], v[5]-v[0]));
            int count = int(12 + 12*d*d*(3-2*d));
            int valid = 0;
            double rgb[3] = {};
            for (int k = 0; k < count; ++k) {
                double pos = 5 * (double(k)/(count - 1) + (jitter(k + x, k*y) - 0.5)/count);
                int ix = std::clamp(int(pos), 0, 4);
                double ox = u[ix] + (pos - ix) * (u[ix+1] - u[ix]);
                double oy = v[ix] + (pos - ix) * (v[ix+1] - v[ix]);
                if (!(ox >= 0 && ox <= 1 && oy >= 0 && oy <= 1)) continue;
                ++valid;
                Color color = bilinear(src, w, h, ox*w - .5, (1-oy)*h - .5);
                for (int c = 0; c < 3; ++c) rgb[c] += color[c];
            }
            layer[row*w+i] = Pixel{byte(rgb[0]/count), byte(rgb[1]/count),
                                   byte(rgb[2]/count), byte(valid*255./count)};
        }
    });
    // Quantize the intermediate layer before compositing the uncovered area.
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double y = (row+.5-h*.5)*540/552 + h*.5 - .5;
        for (int i = 0; i < w; ++i) {
            double x = (i+.5-w*.5)*540/552 + w*.5 - .5;
            Color color = bilinear(layer, w, h, x, y);
            double uncovered = 1 - color[3]/255.;
            int p = int(row)*w+i;
            for (int c = 0; c < 3; ++c) dst[p][c] = byte(color[c] + uncovered*src[p][c]);
            dst[p][3] = src[p][3];
        }
    });
}
}
