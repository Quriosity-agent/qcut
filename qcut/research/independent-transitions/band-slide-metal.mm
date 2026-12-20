#include "band-slide.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions {
namespace {

struct Settings {
  ae::Shutter shutter;
  unsigned inverted, first, base;
  float x, y, scale, edge, tilt, limit;
};

NSString* const source = @R"(
struct Settings {
  float offsets[6];
  uint taps, inverted, first, base;
  float x, y, scale, edge, tilt, limit;
};

struct Vertex {
  float4 pos [[position]];
  float2 uv;
};

// The wipe passes alternate render-target orientation. Raster interpolation
// matters here because one ULP of UV can change a jittered tap.
vertex Vertex bandVertex(uint id [[vertex_id]], constant Settings& p [[buffer(0)]]) {
  const float2 points[] = {{0,0}, {1,0}, {1,1}, {1,1}, {0,1}, {0,0}};
  float2 uv = points[id];
  return {float4((uv - 0.5f) * float2(2, p.inverted ? 2 : -2), 0.5f, 1), uv};
}

fragment float4 wipe(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                     constant Settings& p [[buffer(0)]]) {
  float side = fma(v.uv.x - 0.5f, p.tilt, 0.5f - v.uv.y);
  return side > p.edge - 0.5f ? src.read(uint2(v.pos.xy)) : float4(0);
}

fragment float4 motion(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                       constant Settings& p [[buffer(0)]]) {
  if (v.uv.y <= p.limit) return float4(0);
  float4 sum = 0;
  for (uint k = 0; k < p.taps; ++k) {
    float2 seed = float2((k + v.uv.x) * 13.517f, k * (v.uv.y * 13.517f));
    float t = (float(k) / (p.taps - 1) + jitter(seed) / p.taps) * 5;
    int lo = clamp(int(t), 0, 4);
    float u = v.uv.x + mix(p.offsets[lo], p.offsets[lo + 1], t - lo);
    if (u >= 0 && u <= 1) sum += src.sample(linear, float2(u, 1 - v.uv.y));
  }
  return sum / p.taps;
}

kernel void composite(texture2d<float> blurred [[texture(0)]],
                      texture2d<float> background [[texture(1)]],
                      constant Settings& p [[buffer(0)]], device uchar4* out [[buffer(1)]],
                      uint2 pos [[thread_position_in_grid]]) {
  uint width = blurred.get_width(), height = blurred.get_height();
  if (pos.x >= width || pos.y >= height) return;
  uint i = pos.y * width + pos.x;
  float2 uv = place((float2(pos) + 0.5f) / float2(width, height), float2(p.x, p.y), p.scale);
  float4 back = 0;
  if (!p.first) back = float4(out[i]) / 255;
  else if (p.base) back = quantize(background.sample(linear, uv));
  if (!p.inverted) uv.y = 1 - uv.y;
  float4 front = blurred.sample(linear, uv);
  out[i] = uchar4(rint(saturate(normal(back, front)) * 255));
}
)";

struct Pipelines : ae::Compute {
  id<MTLRenderPipelineState> motion, wipe;
  id<MTLComputePipelineState> composite;

  Pipelines() : Compute(source),
      motion(raster(@"bandVertex", @"motion")), wipe(raster(@"bandVertex", @"wipe")),
      composite(compile(@"composite")) {}
};

struct Frames {
  id<MTLTexture> left = nil, right = nil, blurred = nil, wiped = nil;
  id<MTLBuffer> output = nil;

  bool prepare(id<MTLDevice> device, const Sampler& image, bool edge) {
    if (left && right && blurred && output && (!edge || wiped) &&
        left.width == image.width && left.height == image.height) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                width:image.width height:image.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    desc.storageMode = MTLStorageModeShared;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    blurred = [device newTextureWithDescriptor:desc];
    wiped = edge ? [device newTextureWithDescriptor:desc] : nil;
    output = [device newBufferWithLength:image.width * image.height * 4 options:MTLResourceStorageModeShared];
    return left && right && blurred && output && (!edge || wiped);
  }
};

}  // namespace

bool renderBandsMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                      const BandSlideParameters& p, const BandStack& stack) {
  static_assert(sizeof(Settings) == 64);
  @autoreleasepool {
    static const Pipelines gpu;
    static thread_local Frames frames;
    const auto layers = stack.visible();
    const bool edge = std::any_of(layers.begin(), layers.end(),
                                  [](const auto& layer) { return layer.rows.edge != 0; });
    if (!gpu.motion || !gpu.wipe || !gpu.composite || !frames.prepare(gpu.device, image, edge)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    if (p.outgoing) {
      [frames.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:4 * image.width];
    }
    [frames.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:4 * image.width];
    auto cmd = [gpu.queue commandBuffer];
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].loadAction = MTLLoadActionClear;
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    bool first = true;
    const auto render = [&](id<MTLRenderPipelineState> pipeline, id<MTLTexture> input,
                            id<MTLTexture> target, ae::RowMask rows, const Settings& u) {
      pass.colorAttachments[0].texture = target;
      auto encoder = [cmd renderCommandEncoderWithDescriptor:pass];
      if (!encoder) return false;
      [encoder setRenderPipelineState:pipeline];
      [encoder setVertexBytes:&u length:sizeof(u) atIndex:0];
      [encoder setFragmentBytes:&u length:sizeof(u) atIndex:0];
      [encoder setFragmentTexture:input atIndex:0];
      const auto y = u.inverted ? rows.begin : image.height - rows.end;
      [encoder setScissorRect:MTLScissorRect{0, y, image.width, rows.end - rows.begin}];
      [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
      [encoder endEncoding];
      return true;
    };
    for (const auto& layer : layers) {
      const auto rows = layer.rows;
      if (rows.begin == rows.end) continue;
      const Settings u{layer.shutter, layer.inverted, first, p.base, p.x, p.y, p.scale,
                       rows.edge, layer.inputB ? rows.tilt : -rows.tilt, rows.limit};
      auto input = layer.inputB ? frames.right : frames.left;
      if (rows.edge) {
        auto mask = u;
        mask.inverted = 1;
        if (!render(gpu.wipe, input, frames.wiped, rows, mask)) return false;
        input = frames.wiped;
      }
      if (!render(gpu.motion, input, frames.blurred, rows, u)) return false;

      auto draw = [cmd computeCommandEncoder];
      if (!draw) return false;
      [draw setComputePipelineState:gpu.composite];
      [draw setBytes:&u length:sizeof(u) atIndex:0];
      [draw setBuffer:frames.output offset:0 atIndex:1];
      [draw setTexture:frames.blurred atIndex:0];
      [draw setTexture:frames.right atIndex:1];
      ae::Compute::dispatch(draw, image.width, image.height);
      first = false;
    }
    if (first || !ae::Compute::complete(cmd)) return false;
    std::copy_n(static_cast<const std::uint8_t*>(frames.output.contents), out.size(), out.begin());
    return true;
  }
}

}  // namespace qcut::transitions
