#pragma once

#include "ae-metal.hpp"
#include "sampling.hpp"

namespace qcut::transitions::ae {

inline id<MTLTexture> rgbaSurface(id<MTLDevice> device, const Sampler& grid,
                                  MTLTextureUsage usage, Pixels data = {}) {
  auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                               width:grid.width height:grid.height mipmapped:NO];
  desc.storageMode = MTLStorageModeShared;
  desc.usage = usage;
  auto surface = [device newTextureWithDescriptor:desc];
  if (surface && !data.empty()) {
    [surface replaceRegion:MTLRegionMake2D(0, 0, grid.width, grid.height) mipmapLevel:0
                 withBytes:data.data() bytesPerRow:grid.width * 4];
  }
  return surface;
}

inline id<MTLRenderCommandEncoder> targetEncoder(id<MTLCommandBuffer> cmd, id<MTLTexture> target) {
  auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
  pass.colorAttachments[0].texture = target;
  pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
  pass.colorAttachments[0].storeAction = MTLStoreActionStore;
  return [cmd renderCommandEncoderWithDescriptor:pass];
}

template<class Uniforms>
bool drawSurface(const Compute& gpu, id<MTLRenderPipelineState> pipeline, const Sampler& grid,
                 Pixels a, Output out, const Uniforms& uniforms, Pixels b = {}) {
  if (!pipeline || !supportsSharedTextures(gpu.device)) return false;
  auto left = rgbaSurface(gpu.device, grid, MTLTextureUsageShaderRead, a);
  id<MTLTexture> right = nil;
  if (!b.empty()) right = rgbaSurface(gpu.device, grid, MTLTextureUsageShaderRead, b);
  auto result = rgbaSurface(gpu.device, grid, MTLTextureUsageRenderTarget);
  if (!left || (!b.empty() && !right) || !result) return false;
  auto command = [gpu.queue commandBuffer];
  auto encoder = targetEncoder(command, result);
  if (!encoder) return false;
  [encoder setRenderPipelineState:pipeline];
  [encoder setFragmentTexture:left atIndex:0];
  if (right) [encoder setFragmentTexture:right atIndex:1];
  [encoder setFragmentBytes:&uniforms length:sizeof(uniforms) atIndex:0];
  [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
  [encoder endEncoding];
  if (!Compute::complete(command)) return false;
  [result getBytes:out.data() bytesPerRow:grid.width * 4
       fromRegion:MTLRegionMake2D(0, 0, grid.width, grid.height) mipmapLevel:0];
  return true;
}

template<class Uniforms>
bool drawPair(const Compute& gpu, id<MTLRenderPipelineState> pipeline, const Sampler& grid,
              Pixels a, Pixels b, Output out, const Uniforms& uniforms) {
  return drawSurface(gpu, pipeline, grid, a, out, uniforms, b);
}

}  // namespace qcut::transitions::ae
