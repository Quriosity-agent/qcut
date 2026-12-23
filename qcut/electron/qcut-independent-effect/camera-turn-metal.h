#pragma once
#import <Metal/Metal.h>
#include <atomic>
#include <memory>
#include "camera-shutter.h"
#include "camera-turn-source.h"

namespace camera {
class TurnPipeline {
    friend class TurnRenderer;
    struct Axis { Color pose[6]; float noise[24]; };
    static_assert(sizeof(Axis)==192);
    std::atomic<bool> ready{false};
    id<MTLCommandQueue> queue = nil;
    id<MTLComputePipelineState> pipeline = nil;
    id<MTLBuffer> buffers[5] = {};

    static Color split(double x, double y) {
        float a=x, b=y;
        return Color{a,b,float(x-a),float(y-b)};
    }

    bool prepare(int w, int h, const float *coords) {
        id<MTLDevice> device = MTLCreateSystemDefaultDevice();
        if (!device) return false;
        queue = [device newCommandQueue];
        if (!queue) return false;
        MTLCompileOptions *options = [MTLCompileOptions new];
#if __MAC_OS_X_VERSION_MAX_ALLOWED >= 150000
        if (@available(macOS 15.0, *)) options.mathMode = MTLMathModeSafe;
        else
#endif
        {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
            options.fastMathEnabled = NO;
#pragma clang diagnostic pop
        }
        NSError *error = nil;
        auto source = [NSString stringWithUTF8String:turnMetalSource];
        auto lib = [device newLibraryWithSource:source options:options error:&error];
        auto shader = [lib newFunctionWithName:@"integrate"];
        if (!shader) return false;
        size_t count = size_t(w)*h, bytes = count*sizeof(Pixel);
        size_t lengths[] = {bytes, bytes, (w+h)*sizeof(Axis), count, 13*24*sizeof(Color)};
        for (int k=0; k<5; ++k) {
            buffers[k] = [device newBufferWithLength:lengths[k] options:MTLResourceStorageModeShared];
            if (!buffers[k]) return false;
        }
        // Only the two one-dimensional jitter inputs are invariant across frames.
        auto axes = static_cast<Axis*>(buffers[2].contents);
        for (int i=0; i<w+h; ++i) {
            for (int k=0; k<24; ++k) {
                float a = (i<w ? k+coords[i] : k*coords[i])*13.517f;
                axes[i].noise[k] = a-std::floor(a);
            }
        }
        auto weights = static_cast<Color*>(buffers[4].contents);
        for (int n=12; n<=24; ++n)
            for (int k=0; k<n; ++k)
                weights[(n-12)*24+k] = split(5.*k/(n-1),5./n);
        pipeline = [device newComputePipelineStateWithFunction:shader error:&error];
        return pipeline && pipeline.maxTotalThreadsPerThreadgroup>=128;
    }

    void project(int w, int h, const float *coords, const double *plan) {
#pragma clang fp contract(off)
        auto axes = static_cast<Axis*>(buffers[2].contents);
        for (int i=0; i<w; ++i) {
            double x = coords[i]-.5;
            for (int k=0; k<6; ++k) {
                double u = .5+x*plan[7+k*2], v = .5-x*plan[6+k*2]*w/h;
                axes[i].pose[k] = split(u*w*256-128,v*h*256-128);
            }
        }
        auto counts = static_cast<uint8_t*>(buffers[3].contents);
        dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t j) {
#pragma clang fp contract(off)
            double y = coords[w+j];
            for (int k=0; k<6; ++k) {
                double dy = -(y-.5)*h*256;
                axes[w+j].pose[k] = split(dy*plan[6+k*2],dy*plan[7+k*2]);
            }
            for (int i=0; i<w; ++i) {
                auto a = turnPoint(coords[i],y,w,h,plan,0);
                auto b = turnPoint(coords[i],y,w,h,plan,5);
                counts[j*w+i] = tapCount(a,b);
            }
        });
    }

    bool dispatch(int w, int h) {
        auto command = [queue commandBuffer];
        auto encoder = [command computeCommandEncoder];
        if (!encoder) return false;
        [encoder setComputePipelineState:pipeline];
        for (int k=0; k<5; ++k) [encoder setBuffer:buffers[k] offset:0 atIndex:k];
        int wh[] = {w,h};
        [encoder setBytes:wh length:sizeof(wh) atIndex:5];
        [encoder dispatchThreadgroups:MTLSizeMake((w+15)/16,(h+7)/8,1)
                threadsPerThreadgroup:MTLSizeMake(16,8,1)];
        [encoder endEncoding];
        [command commit];
        [command waitUntilCompleted];
        return command.status==MTLCommandBufferStatusCompleted;
    }

    void disable() {
        pipeline = nil;
        queue = nil;
        for (auto &buffer : buffers) buffer = nil;
    }

public:
    bool draw(const Pixel *src, Pixel *dst, const Pixel *layer, int w, int h,
              const float *coords, const double *plan) {
        @autoreleasepool {
            if (!pipeline) return false;
            project(w,h,coords,plan);
            memcpy(buffers[0].contents,layer,size_t(w)*h*sizeof(Pixel));
            if (!dispatch(w,h)) {
                disable();
                return false;
            }
            auto pixels = static_cast<const Pixel*>(buffers[1].contents);
            auto counts = static_cast<const uint8_t*>(buffers[3].contents);
            dispatch_apply(h, DISPATCH_APPLY_AUTO, ^(size_t row) {
                for (int x=0; x<w; ++x) {
                    int p = row*w+x;
                    dst[p] = pixels[p][3]==255
                        ? shutterPixel(src[p],layer,w,h,coords[x],coords[w+row],plan,true,false)
                        : compositeTurn(pixels[p],src[p],counts[p]);
                }
            });
            return true;
        }
    }
};

class TurnRenderer {
    std::shared_ptr<TurnPipeline> pipeline;

public:
    void prepare(int w, int h, const float *coords) {
        if (pipeline) return;
        auto job = std::make_shared<TurnPipeline>();
        pipeline = job;
        // The worker can close before Metal finishes compiling. The job owns all inputs.
        std::vector<float> axis(coords,coords+w+h);
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0), ^{
            @autoreleasepool {
                if (job->prepare(w,h,axis.data()))
                    job->ready.store(true,std::memory_order_release);
                else job->disable();
            }
        });
    }

    bool draw(const Pixel *src, Pixel *dst, const Pixel *layer, int w, int h,
              const float *coords, const double *plan) {
        if (!pipeline) prepare(w,h,coords);
        if (!pipeline->ready.load(std::memory_order_acquire)) return false;
        return pipeline->draw(src,dst,layer,w,h,coords,plan);
    }
};
}
