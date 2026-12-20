#include "circle-split.hpp"

#include "ae-metal-blur.hpp"

namespace qcut::transitions {
namespace {

struct Uniforms {
  float offset, cosine, sine, radius, arc;
  unsigned masked, first;
};

NSString* const source = @R"(
struct Uniforms {
  float offset, cosine, sine, radius, arc;
  uint masked, first;
};

kernel void blur(texture2d<float> src [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Uniforms& p [[buffer(0)]], uint2 pos [[thread_position_in_grid]]) {
  if (pos.x >= dst.get_width() || pos.y >= dst.get_height()) return;
  float2 size(dst.get_width(), dst.get_height());
  float2 uv = (float2(pos) + .5f) / size;
  float step = min(size.x, size.y) / (1008.f * size.x);
  dst.write(p.masked ? arcBlur(src, uv, size, p.arc) : slideBlur(src, uv, step, p.radius), pos);
}

kernel void draw(texture2d<float> blurred [[texture(0)]],
                 constant Uniforms& p [[buffer(0)]], device uchar4* output [[buffer(1)]],
                 device const uchar* matte [[buffer(2)]], uint2 pos [[thread_position_in_grid]]) {
  uint width = blurred.get_width(), height = blurred.get_height();
  if (pos.x >= width || pos.y >= height) return;
  uint index = pos.y * width + pos.x;
  float2 size(width, height), xy = float2(pos) + .5f;
  float4 top;
  if (p.masked) {
    if (!matte[index]) return;
    float2 d = xy - size * .5f;
    float2 uv = .5f + (d * p.cosine + float2(d.y, -d.x) * p.sine) / size;
    if (any(uv < 0) || any(uv > 1)) return;
    top = quantize(blurred.sample(linear, uv));
    top = quantize(top * (float(matte[index]) / 255));
  } else {
    float2 uv = xy / size;
    uv.x = 1.f - abs(1.f - abs(uv.x - p.offset));
    top = quantize(blurred.sample(linear, uv));
  }
  if (!p.first) {
    float4 base = float4(output[index]) / 255;
    top = straightMix(base, top);
  }
  output[index] = uchar4(rint(saturate(top) * 255));
}
)";

struct Pipelines : ae::Compute {
  id<MTLComputePipelineState> blur, draw;

  Pipelines() : Compute(ae::withBlur(source)) {
    blur = compile(@"blur");
    draw = compile(@"draw");
  }
};

struct Frames {
  id<MTLTexture> left = nil, right = nil, blurred = nil;
  id<MTLBuffer> mask = nil, output = nil;

  bool prepare(id<MTLDevice> device, const Sampler& image, Pixels matte) {
    if (left && right && blurred && mask && output &&
        left.width == image.width && left.height == image.height) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                width:image.width height:image.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    desc.storageMode = MTLStorageModeShared;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    blurred = [device newTextureWithDescriptor:desc];
    mask = [device newBufferWithBytes:matte.data() length:matte.size() options:MTLResourceStorageModeShared];
    output = [device newBufferWithLength:4 * matte.size() options:MTLResourceStorageModeShared];
    return left && right && blurred && mask && output;
  }
};

}  // namespace

bool renderCircleMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                       Pixels matte, const CircleSplitParameters& p, const CircleStack& stack) {
  static_assert(sizeof(Uniforms) == 28);
  @autoreleasepool {
    static const Pipelines gpu;
    static thread_local Frames textures;
    if (!gpu.blur || !gpu.draw || !textures.prepare(gpu.device, image, matte)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = image.width * 4;
    const auto layers = stack.visible();
    if (p.outgoing || !layers[0].inputB) {
      [textures.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:stride];
    }
    if (p.incoming) {
      [textures.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:stride];
    }
    const auto cmd = [gpu.queue commandBuffer];
    const float spin = p.spin * ae::radians;
    for (std::size_t i = 0; i < layers.size(); ++i) {
      const auto& layer = layers[i];
      const Uniforms u{layer.offset, std::cos(spin), std::sin(spin), std::floor(p.gaussian),
                       p.radial, unsigned(layer.masked), unsigned(i == 0)};
      for (bool draw : {false, true}) {
        auto encoder = [cmd computeCommandEncoder];
        if (!encoder) return false;
        [encoder setComputePipelineState:draw ? gpu.draw : gpu.blur];
        [encoder setBytes:&u length:sizeof(u) atIndex:0];
        if (draw) {
          [encoder setTexture:textures.blurred atIndex:0];
          [encoder setBuffer:textures.output offset:0 atIndex:1];
          [encoder setBuffer:textures.mask offset:0 atIndex:2];
        } else {
          [encoder setTexture:layer.inputB ? textures.right : textures.left atIndex:0];
          [encoder setTexture:textures.blurred atIndex:1];
        }
        ae::Compute::dispatch(encoder, image.width, image.height);
      }
    }
    if (!ae::Compute::complete(cmd)) return false;
    std::copy_n(static_cast<const std::uint8_t*>(textures.output.contents), out.size(), out.begin());
    return true;
  }
}

}  // namespace qcut::transitions
