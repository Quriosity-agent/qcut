#pragma once
#include "camera-optics.h"

namespace camera {
inline double mirrorCoordinate(double v) {
    return std::abs(v - 2*std::floor(v*.5+.5));
}

inline void shakeFrame(const Pixel *src, Pixel *dst, Pixel *layer, int w, int h,
                       const float *coords, const double *plan) {
    double amount=plan[0];
    if (amount != 0) {
        dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
            double v = (coords[w+row]-.5)*amount;
            for (int i=0; i<w; ++i) {
                int p = int(row)*w+i;
                double u = (coords[i]-.5)*amount;
                double steps = 160*(.9*std::hypot(u,v)+.1)+5;
                double dither = jitter(coords[i],coords[w+row])-.5;
                double rgb[3] = {double(src[p][0]),double(src[p][1]),double(src[p][2])};
                for (int k=1; k<=steps; ++k) {
                    double t = (k-dither)/steps;
                    double a = (i+.5)/w-u*t, b = (row+.5)/h+v*t;
                    double x = (amount>0 ? a : mirrorCoordinate(a))*w-.5;
                    double y = (amount>0 ? b : mirrorCoordinate(b))*h-.5;
                    Color color = bilinear(src,w,h,x,y);
                    for (int c=0;c<3;++c) rgb[c] += color[c];
                }
                int count = int(steps)+1;
                layer[p] = Pixel{byte(rgb[0]/count),byte(rgb[1]/count),byte(rgb[2]/count),255};
            }
        });
    }
    const Pixel *image = amount == 0 ? src : layer;
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double y = mirrorCoordinate((row+.5)/h+plan[2])*h-.5;
        for (int i=0; i<w; ++i) {
            double x = mirrorCoordinate((i+.5)/w+plan[1])*w-.5;
            int p = int(row)*w+i;
            dst[p] = roundedPixel(bilinear(image,w,h,x,y));
            dst[p][3] = src[p][3];
        }
    });
}

inline bool exposureFrame(const Pixel *src, Pixel *dst, Pixel *layer, Pixel *temp,
                          int w, int h, const float *coords, const double *plan,
                          int count, bool turn, bool shake) {
    if (shake) {
        if (count!=3 || std::abs(plan[0])>1 || std::abs(plan[1])>1 || std::abs(plan[2])>1) return false;
        shakeFrame(src,dst,layer,w,h,coords,plan);
        return true;
    }
    if (turn) {
        if (count!=18 || plan[0]<1 || plan[3]<0 || plan[4]<0) return false;
        for (int i=0;i<count;++i) if (std::abs(plan[i])>16) return false;
        turnOptics(src,layer,temp,w,h,plan);
    } else {
        if (count<18 || count>128 || plan[14]<1 || plan[14]>w ||
            plan[15]<1 || plan[15]>h || plan[16]<0 || plan[16]>16384 || plan[17]!=1) return false;
        for (int i=0;i<14;++i) if (std::abs(plan[i])>320) return false;
        for (int i=18;i<count;++i) if (plan[i]<0 || plan[i]>1) return false;
        springBlur(src,layer,temp,w,h,plan,count);
    }
    bool single = turn && plan[6] == plan[16] && plan[7] == plan[17];
    // At a still half-turn every shutter tap lands on the same texel.
    if (single && std::abs(plan[6]) < 1e-12 && std::abs(plan[7]) == 1) {
        const bool reverse = plan[7] < 0;
        dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
            for (int i=0; i<w; ++i) {
                int p = int(row)*w+i;
                Pixel value = layer[reverse ? w*h-1-p : p];
                value[3] = src[p][3];
                dst[p] = value;
            }
        });
        return true;
    }
    dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
#pragma clang fp contract(off)
        double y=coords[w+row];
        for (int i=0;i<w;++i) {
            double x=coords[i],u[6],v[6];
            for (int k=0;k<(single ? 1 : 6);++k) {
                if (turn) {
                    double s=plan[6+k*2], c=plan[7+k*2];
                    u[k]=.5+(x-.5)*c-(y-.5)*s*h/w;
                    v[k]=.5+(x-.5)*s*w/h+(y-.5)*c;
                } else {
                    u[k]=.5+(x-plan[2+k*2]);
                    v[k]=.5+(y-plan[3+k*2]);
                }
            }
            if (single) {
                Color value = bilinear(layer,w,h,u[0]*w-.5,(1-v[0])*h-.5);
                int p = int(row)*w+i;
                dst[p] = roundedPixel(value);
                dst[p][3] = src[p][3];
                continue;
            }
            double d=std::min(1.,5*std::hypot(u[5]-u[0],v[5]-v[0]));
            int samples=int(12+12*d*d*(3-2*d)), valid=0;
            double rgb[3]={};
            for(int k=0;k<samples;++k){
                double pos=5*(double(k)/(samples-1)+(jitter(k+x,k*y)-.5)/samples);
                int m=std::clamp(int(pos),0,4);
                double tx=u[m]+(u[m+1]-u[m])*(pos-m);
                double ty=v[m]+(v[m+1]-v[m])*(pos-m);
                if (turn && (tx<0 || ty<0 || tx>1 || ty>1)) continue;
                ++valid;
                Color color=bilinear(layer,w,h,mirrorCoordinate(tx)*w-.5,(1-mirrorCoordinate(ty))*h-.5);
                for (int c=0;c<3;++c) rgb[c]+=color[c];
            }
            int p=int(row)*w+i;
            for (int c=0;c<3;++c) {
                uint8_t value=byte(rgb[c]/samples);
                dst[p][c]=turn ? byte(value+(1-double(valid)/samples)*src[p][c]) : byte(value*plan[1]);
            }
            dst[p][3]=src[p][3];
        }
    });
    return true;
}
}
