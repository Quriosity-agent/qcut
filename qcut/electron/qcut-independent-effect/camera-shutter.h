#pragma once
#include "camera-optics.h"

namespace camera {
struct ShutterPoint { double u, v; };

inline ShutterPoint turnPoint(double x, double y, int w, int h, const double *plan, int k) {
#pragma clang fp contract(off)
    const double s = plan[6+k*2], c = plan[7+k*2];
    return {.5+(x-.5)*c-(y-.5)*s*h/w, .5+(x-.5)*s*w/h+(y-.5)*c};
}

inline int tapCount(ShutterPoint start, ShutterPoint end) {
#pragma clang fp contract(off)
    double d = std::min(1., 5*std::hypot(end.u-start.u, end.v-start.v));
    return int(12+12*d*d*(3-2*d));
}

inline double mirrorCoordinate(double v) {
    return std::abs(v - 2*std::floor(v*.5+.5));
}

inline Pixel compositeTurn(Pixel current, Pixel original, int taps) {
#pragma clang fp contract(off)
    // The shutter buffer stores covered taps in alpha. Fill corners after the UNORM write.
    if (current[3] < taps) {
        double missing = 1.-double(current[3])/taps;
        for (int c=0; c<3; ++c) current[c] = byte(current[c]+missing*original[c]);
    }
    current[3] = original[3];
    return current;
}

inline Pixel shutterPixel(Pixel original, const Pixel *layer, int w, int h, double x, double y,
                          const double *plan, bool turn, bool single) {
#pragma clang fp contract(off)
    if (single) {
        auto pt = turnPoint(x,y,w,h,plan,0);
        Pixel color = roundedPixel(bilinear(layer,w,h,pt.u*w-.5,(1-pt.v)*h-.5));
        color[3] = original[3];
        return color;
    }
    ShutterPoint points[6];
    for (int k=0; k<6; ++k)
        points[k] = turn ? turnPoint(x,y,w,h,plan,k)
                         : ShutterPoint{.5+(x-plan[2+k*2]), .5+(y-plan[3+k*2])};
    int taps = tapCount(points[0],points[5]), valid = 0;
    double rgb[3] = {};
    for (int k=0; k<taps; ++k) {
        double pos = 5*(double(k)/(taps-1)+(jitter(k+x,k*y)-.5)/taps);
        int m = std::clamp(int(pos),0,4);
        double u = points[m].u+(points[m+1].u-points[m].u)*(pos-m);
        double v = points[m].v+(points[m+1].v-points[m].v)*(pos-m);
        if (turn && (u<0 || v<0 || u>1 || v>1)) continue;
        ++valid;
        Color color = bilinear(layer,w,h,mirrorCoordinate(u)*w-.5,(1-mirrorCoordinate(v))*h-.5);
        for (int c=0; c<3; ++c) rgb[c]+=color[c];
    }
    Pixel result = {byte(rgb[0]/taps), byte(rgb[1]/taps), byte(rgb[2]/taps), uint8_t(valid)};
    if (turn) return compositeTurn(result,original,taps);
    for (int c=0; c<3; ++c) result[c] = byte(result[c]*plan[1]);
    result[3] = original[3];
    return result;
}
}
