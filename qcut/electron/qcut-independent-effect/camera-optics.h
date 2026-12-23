#pragma once
#include "camera-rewind.h"

namespace camera {
inline Pixel roundedPixel(Color a) {
    return Pixel{byte(a[0]), byte(a[1]), byte(a[2]), 255};
}

inline double luma(Color p) {
#pragma clang fp contract(off)
    return p[0]*.299 + p[1]*.587 + p[2]*.114;
}

inline void turnOptics(const Pixel *src, Pixel *layer, Pixel *temp, int w, int h,
                       const double *plan) {
    const double scale = plan[0], x = plan[1], y = plan[2];
    const double k1 = plan[3], k2 = plan[4], gain = plan[5];
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double sy = (((row+.5)/h-y)/scale+.5)*h-.5;
        for (int i=0; i<w; ++i) {
            double sx = (((i+.5)/w-x)/scale+.5)*w-.5;
            layer[row*w+i] = roundedPixel(bilinear(src, w, h, sx, sy));
        }
    });
    if (!k1) return;
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double v = (row+.5)/h-.5;
        for (int i=0; i<w; ++i) {
            double u = (i+.5)/w-.5;
            double d = std::hypot(u, v*h/w), z = 1/(1+k1*d+k2*d*d);
            temp[row*w+i] = roundedPixel(bilinear(layer,w,h,(.5+u*z)*w-.5,(.5+v*z)*h-.5));
        }
    });
    // Preserve the two quantized texture boundaries before and after FXAA.
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        int j = int(row);
        int upper = std::max(j-1, 0)*w, lower = std::min(j+1, h-1)*w;
        for (int i=0; i<w; ++i) {
            int l = std::max(i-1, 0), r = std::min(i+1, w-1);
            double a = luma(read(temp,lower+l)), b = luma(read(temp,lower+r));
            double c = luma(read(temp,upper+l)), d = luma(read(temp,upper+r));
            double e = luma(bilinear(temp,w,h,(i+.5)/w-.5,h-.5-(1-(j+.5)/h)));
            double u = c+d-a-b, v = b+d-a-c;
            double n = std::min(std::abs(u),std::abs(v)) + std::max((a+b+c+d)/32, 255./128);
            double dx = std::clamp(u/n, -8., 8.), dy = std::clamp(v/n, -8., 8.);
            Color near1 = bilinear(temp,w,h,i+dx/6,j+dy/6);
            Color near2 = bilinear(temp,w,h,i-dx/6,j-dy/6);
            double rgb[3];
            for (int k=0; k<3; ++k) rgb[k] = .5*(double(near1[k])+near2[k]);
            double z = rgb[0]*.299+rgb[1]*.587+rgb[2]*.114;
            if (z >= std::min({a,b,c,d,e}) && z <= std::max({a,b,c,d,e})) {
                Color far1 = bilinear(temp,w,h,i+dx*.5,j+dy*.5);
                Color far2 = bilinear(temp,w,h,i-dx*.5,j-dy*.5);
                for (int k=0; k<3; ++k) rgb[k] = .5*(rgb[k]+.5*(double(far1[k])+far2[k]));
            }
            for (int k=0; k<3; ++k) layer[j*w+i][k] = byte(byte(rgb[k])*gain);
        }
    });
}

inline void springBlur(const Pixel *src, Pixel *layer, Pixel *temp, int w, int h,
                       const double *plan, int count) {
    const int sw=int(plan[14]), sh=int(plan[15]), extent=count-18;
    const double step = plan[16];
    dispatch_apply(sh, DISPATCH_APPLY_AUTO, ^(size_t j) {
#pragma clang fp contract(off)
        for (int i=0; i<sw; ++i)
            temp[j*sw+i] = roundedPixel(bilinear(src,w,h,(i+.5)*w/sw-.5,(j+.5)*h/sh-.5));
    });
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t j) {
#pragma clang fp contract(off)
        for (int i=0; i<w; ++i) {
            double rgb[3] = {}, sum=0;
            double x = (i+.5)*sw/w-.5;
            for (int k=-extent; k<=extent; ++k) {
                double v = (j+.5)/h+k*step;
                if (v < 0 || v > 1) continue;
                Color color = bilinear(temp,sw,sh,x,v*sh-.5);
                double weight = plan[17+std::abs(k)];
                for (int m=0; m<3; ++m) rgb[m] += weight*color[m];
                sum += weight;
            }
            layer[j*w+i] = Pixel{byte(rgb[0]/sum),byte(rgb[1]/sum),byte(rgb[2]/sum),255};
        }
    });
}
}
