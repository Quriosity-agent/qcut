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

// The sampler keeps four fractional bits per channel before the UNORM write.
// Midpoints resolve towards the center of the byte range.
inline Pixel turnPixel(Color c) {
    Color bias = (c < 128.f) ? Color(17.f/32.f) : Color(15.f/32.f);
    return __builtin_convertvector(c+bias, Pixel);
}

inline Color edgeSample(const Pixel *image, int w, int h, double x, double y) {
    Color c = bilinear(image,w,h,x,y);
    return __builtin_elementwise_floor(c*16.f+.5f)*.0625f;
}

struct TurnAxis {
    float lo, hi, reciprocal;
    TurnAxis(float scale, float offset) {
#pragma clang fp contract(off)
        lo = float(offset - 10.*scale);
        hi = float(offset + 10.*scale);
        reciprocal = float(10./((hi+1e-5f)-double(lo)));
    }
};

inline void turnOptics(const Pixel *src, Pixel *layer, Pixel *temp, int w, int h,
                       const double *plan) {
    const double k1 = plan[3], k2 = plan[4], gain = plan[5];
    const float aspect = float(w)/h, scale = float(plan[0]);
    const TurnAxis x(scale*aspect, float((plan[1]-.5)*2*aspect)), y(scale, float((.5-plan[2])*2));
    // Each projection triangle extends the shared diagonal by 1e-5 in view space.
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double cy = 1-(row+.5)*2/h;
        double v = (cy-y.lo)*y.reciprocal-4.5;
        double top = (y.hi-cy)*y.reciprocal-4.5;
        for (int i=0; i<w; ++i) {
            double cx = ((i+.5)*2/w-1)*aspect;
            double u = (cx-x.lo)*x.reciprocal-4.5;
            bool alternate = u+v > 1;
            double sx = (alternate ? 5.5-(x.hi-cx)*x.reciprocal : u)*w-.5;
            double sy = (alternate ? top : 1-v)*h-.5;
            layer[row*w+i] = turnPixel(bilinear(src,w,h,sx,sy));
        }
    });
    if (!k1) return;
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double v = (row+.5)/h-.5, dy = v*h/w;
        for (int i=0; i<w; ++i) {
            double u = (i+.5)/w-.5;
            double d = std::sqrt(u*u+dy*dy), z = 1/(1+k1*d+k2*d*d);
            temp[row*w+i] = turnPixel(bilinear(layer,w,h,(.5+u*z)*w-.5,(.5+v*z)*h-.5));
        }
    });
    std::array<uint8_t,256> exposure;
    for (int k=0; k<256; ++k) exposure[k]=byte(k*gain);
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        int j = int(row);
        int upper = std::max(j-1, 0)*w, lower = std::min(j+1, h-1)*w;
        for (int i=0; i<w; ++i) {
            int l = std::max(i-1, 0), r = std::min(i+1, w-1);
            double a = luma(read(temp,lower+l)), b = luma(read(temp,lower+r));
            double c = luma(read(temp,upper+l)), d = luma(read(temp,upper+r));
            double u = c+d-a-b, v = b+d-a-c;
            double n = std::min(std::abs(u),std::abs(v)) + std::max((a+b+c+d)/32, 255./128);
            double dx = std::clamp(u/n, -8., 8.), dy = std::clamp(v/n, -8., 8.);
            int p = j*w+i;
            Pixel result = temp[p];
            if (std::max(std::abs(dx),std::abs(dy)) >= 1./256) {
                Color edge = (edgeSample(temp,w,h,i+dx/6,j+dy/6)+
                              edgeSample(temp,w,h,i-dx/6,j-dy/6))*.5f;
                double z = luma(edge), lo = std::min({a,b,c,d}), hi = std::max({a,b,c,d});
                if (z < lo || z > hi) {
                    double e = luma(edgeSample(temp,w,h,(i+.5)/w-.5,h-.5-(1-(j+.5)/h)));
                    lo = std::min(lo,e);
                    hi = std::max(hi,e);
                }
                if (z >= lo && z <= hi) {
                    Color far = edgeSample(temp,w,h,i+dx*.5,j+dy*.5)+
                                edgeSample(temp,w,h,i-dx*.5,j-dy*.5);
                    edge = edge*.5f+far*.25f;
                }
                Color bias = (edge < 128.f) ? Color(.5f) : Color(.5f-1.f/64.f);
                result = __builtin_convertvector(edge+bias, Pixel);
            }
            if (gain!=1)
                for (int k=0; k<3; ++k) result[k] = exposure[result[k]];
            layer[p] = result;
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
