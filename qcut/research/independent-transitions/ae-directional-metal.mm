#include "ae-directional.hpp"
#include "ae-metal-blur.hpp"

namespace qcut::transitions::ae {
namespace {

struct Settings {
  float opacity, dx, dy, taps, sigma, gain, gamma;
};

NSString* const source = @R"(
struct Settings {
  float opacity, dx, dy, taps, sigma, gain, gamma;
};

kernel void combine(texture2d<float, access::read> a [[texture(0)]],
                    texture2d<float, access::write> dst [[texture(1)]],
                    texture2d<float, access::read> b [[texture(2)]],
                    constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  dst.write(normal(b.read(xy), a.read(xy) * p.opacity), xy);
}

kernel void scaleDown(texture2d<float> src [[texture(0)]],
                      texture2d<float, access::write> dst [[texture(1)]],
                      uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  dst.write(src.sample(linear, uv), xy);
}

kernel void streak(texture2d<float> src [[texture(0)]],
                   texture2d<float, access::write> dst [[texture(1)]],
                   constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  float4 sum = src.sample(linear, uv);
  float total = 1;
  for (uint i = 1; i <= uint(p.taps); ++i) {
    float2 shift = i * float2(p.dx, p.dy);
    float weight = exp(-0.5f * dot(shift, shift) / (p.sigma * p.sigma));
    if (all(uv + shift <= 1.f)) {
      sum += weight * src.sample(linear, uv + shift);
      total += weight;
    }
    if (all(uv - shift >= 0.f)) {
      sum += weight * src.sample(linear, uv - shift);
      total += weight;
    }
  }
  // Preserve RGBA8 rounding before exposure lifts near-black values.
  dst.write(sum / total, xy);
}

kernel void expose(texture2d<float, access::read> src [[texture(0)]],
                   texture2d<float, access::write> dst [[texture(1)]],
                   constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float4 blurred = src.read(xy);
  blurred.rgb = pow(blurred.rgb * p.gain, p.gamma);
  dst.write(blurred, xy);
}
)";

struct Pipelines : Compute {
  id<MTLComputePipelineState> combine, scaleDown, streak, expose;
  Pipelines() : Compute(withBlur(source)), combine(compile(@"combine")),
      scaleDown(compile(@"scaleDown")), streak(compile(@"streak")), expose(compile(@"expose")) {}
};

struct Frames {
  id<MTLTexture> a = nil, b = nil, mixed = nil, reduced = nil;

  bool prepare(id<MTLDevice> device, const Sampler& image, const DirectionalKernel& kernel) {
    const auto width = kernel.reduced(image.width);
    const auto height = kernel.reduced(image.height);
    if (!a || !b || !mixed || a.width != image.width || a.height != image.height) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                  width:image.width height:image.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      a = [device newTextureWithDescriptor:desc];
      b = [device newTextureWithDescriptor:desc];
      desc.storageMode = MTLStorageModePrivate;
      mixed = [device newTextureWithDescriptor:desc];
    }
    if (!reduced || width != reduced.width || height != reduced.height) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                  width:width height:height mipmapped:NO];
      desc.storageMode = MTLStorageModePrivate;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      reduced = [device newTextureWithDescriptor:desc];
    }
    return a && b && mixed && reduced;
  }
};

}  // namespace

bool renderDirectionalMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                            const DirectionalParameters& p, const DirectionalKernel& kernel) {
  @autoreleasepool {
    static const Pipelines gpu;
    static thread_local Frames frames;
    if (!gpu.combine || !gpu.scaleDown || !gpu.streak || !gpu.expose ||
        !frames.prepare(gpu.device, image, kernel)) return false;
    const Settings u{p.opacity, p.horizontal ? kernel.step : 0, p.horizontal ? 0 : kernel.step,
                     kernel.samples, kernel.sigma, std::exp2(p.exposure / 2.2f), 1.f / p.gamma};
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = 4 * image.width;
    [frames.a replaceRegion:region mipmapLevel:0 withBytes:(p.inputB ? b : a).data() bytesPerRow:stride];
    auto cmd = [gpu.queue commandBuffer];
    const auto run = [&](id<MTLComputePipelineState> pipeline, id<MTLTexture> input, id<MTLTexture> output) {
      auto encoder = [cmd computeCommandEncoder];
      if (!encoder) return false;
      [encoder setComputePipelineState:pipeline];
      [encoder setBytes:&u length:sizeof(u) atIndex:0];
      [encoder setTexture:input atIndex:0];
      [encoder setTexture:output atIndex:1];
      if (pipeline == gpu.combine) [encoder setTexture:frames.b atIndex:2];
      Compute::dispatch(encoder, output.width, output.height);
      return true;
    };
    auto imageLayer = frames.a;
    if (p.opacity != 1) {
      [frames.b replaceRegion:region mipmapLevel:0 withBytes:(p.inputB ? a : b).data() bytesPerRow:stride];
      if (!run(gpu.combine, imageLayer, frames.mixed)) return false;
      imageLayer = frames.mixed;
    }
    if (!run(gpu.scaleDown, imageLayer, frames.reduced) ||
        !run(gpu.streak, frames.reduced, frames.mixed) ||
        !run(gpu.expose, frames.mixed, frames.a) || !Compute::complete(cmd)) return false;
    [frames.a getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions::ae
