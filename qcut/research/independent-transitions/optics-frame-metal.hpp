#pragma once
#include <initializer_list>

#include "ae-layers.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::ae {

class OpticsFrame {
  const Compute& gpu_;
  const std::size_t width_, height_;
  id<MTLCommandBuffer> command_;

 public:
  OpticsFrame(const Compute& gpu, const Sampler& frame)
      : gpu_(gpu),
        width_(frame.width),
        height_(frame.height),
        command_([gpu.queue commandBuffer]) {}
  id<MTLTexture> surface(float scale = 1) const {
    auto desc = [MTLTextureDescriptor
        texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                     width:std::max(1u, unsigned(width_ * scale))
                                    height:std::max(1u, unsigned(height_ * scale))
                                 mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    auto texture = [gpu_.device newTextureWithDescriptor:desc];
    if (!texture) throw std::runtime_error("Cannot allocate optics surface");
    return texture;
  }
  id<MTLTexture> upload(Pixels src) const {
    auto result = surface();
    [result replaceRegion:MTLRegionMake2D(0, 0, width_, height_)
              mipmapLevel:0
                withBytes:src.data()
              bytesPerRow:4 * width_];
    return result;
  }
  void run(id<MTLComputePipelineState> kernel, id<MTLTexture> target,
           std::initializer_list<id<MTLTexture>> inputs,
           std::initializer_list<float> params) const {
    runPacked(kernel, target, inputs, params);
  }
  void runPacked(id<MTLComputePipelineState> kernel, id<MTLTexture> target,
                 std::initializer_list<id<MTLTexture>> inputs,
                 std::span<const float> params) const {
    auto encoder = [command_ computeCommandEncoder];
    if (!kernel || !encoder) throw std::runtime_error("Missing optics Metal kernel or encoder");
    [encoder setComputePipelineState:kernel];
    [encoder setTexture:target atIndex:0];
    unsigned k = 1;
    for (auto input : inputs) [encoder setTexture:input atIndex:k++];
    [encoder setBytes:params.data() length:params.size_bytes() atIndex:0];
    Compute::dispatch(encoder, target.width, target.height);
  }
  void finish(id<MTLTexture> result, Output dst) const {
    if (!Compute::complete(command_)) throw std::runtime_error("Optics filter failed");
    [result getBytes:dst.data()
         bytesPerRow:width_ * 4
          fromRegion:MTLRegionMake2D(0, 0, width_, height_)
         mipmapLevel:0];
  }
};
}  // namespace qcut::transitions::ae
