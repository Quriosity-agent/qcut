#pragma once
#include "camera-rewind.h"

namespace camera {
inline void pushFrame(const Pixel *src, Pixel *dst, Pixel *layer, int w, int h,
                      const float *cols, const float *rows, double scale, double amount) {
    if (amount > 0) {
        int x0 = std::max(0, int(std::floor((w-w/scale)*.5))-1);
        int y0 = std::max(0, int(std::floor((h-h/scale)*.5))-1);
        dispatch_apply(h-2*y0, DISPATCH_APPLY_AUTO, ^(size_t offset) {
#pragma clang fp contract(off)
            int j = int(offset)+y0;
            double dy = (rows[j]-.5)*amount;
            for (int i = x0; i < w-x0; ++i) {
                double dx = (cols[i]-.5)*amount;
                double steps = 160*(.9*std::hypot(dx,dy)+.1)+5;
                double dither = jitter(cols[i],rows[j])-.5;
                int p = j*w+i;
                double rgb[3] = {double(src[p][0]),double(src[p][1]),double(src[p][2])};
                for (int k = 1; k <= steps; ++k) {
                    double t = (k-dither)/steps;
                    Color color = bilinear(src, w, h, i-dx*w*t, j+dy*h*t);
                    for (int c = 0; c < 3; ++c) rgb[c] += color[c];
                }
                int count = int(steps)+1;
                layer[p] = Pixel{byte(rgb[0]/count),byte(rgb[1]/count),byte(rgb[2]/count),src[p][3]};
            }
        });
    }
    const Pixel *image = amount > 0 ? layer : src;
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double y = (row+.5-h*.5)/scale+h*.5-.5;
        for (int i = 0; i < w; ++i) {
            double x = (i+.5-w*.5)/scale+w*.5-.5;
            Color color = bilinear(image, w, h, x, y);
            int p = int(row)*w+i;
            dst[p] = Pixel{byte(color[0]),byte(color[1]),byte(color[2]),src[p][3]};
        }
    });
}
}
