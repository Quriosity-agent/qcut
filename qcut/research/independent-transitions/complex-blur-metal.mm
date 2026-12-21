#include "ae-aperture.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::ae {
namespace {
NSString* const source = @R"(
struct Optics {
  float alpha, radius, exposure, region;
  float pixelX, pixelY;
  uint interior, count;
  float scale[6], shift[6];
  uint motion, uniformScale;
};
struct Vertex {
  float4 pos [[position]];
  float2 uv;
};
vertex Vertex project(uint i [[vertex_id]]) {
  const float2 quad[] = {{0, 0}, {1, 0}, {1, 1}, {1, 1}, {0, 1}, {0, 0}};
  float2 st = quad[i];
  return {float4(st * 2 - 1, .5f, 1), st};
}
fragment float4 camera(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                       constant Optics& p [[buffer(0)]]) {
  if (!p.motion) return src.read(uint2(v.pos.xy));
  float2 path[6];
  for (uint i = 0; i < 6; ++i) {
    float2 point = v.uv - .5f;
    point.y -= p.shift[i];
    path[i] = .5f + point / float2(p.scale[i], p.uniformScale ? p.scale[i] : 1.f);
  }
  float4 sum = 0;
  for (uint i = 0; i < 12; ++i) {
    float j = jitter(float2((i + v.uv.x) * 13.517f, i * (v.uv.y * 13.517f)));
    float t = (float(i) / 11.f + j / 12.f) * 5;
    uint k = clamp(int(t), 0, 4);
    float2 uv = 1 - abs(fract(mix(path[k], path[k+1], t - k) * .5f) * 2 - 1);
    uv.y = 1 - uv.y;
    sum += src.sample(linear, uv);
  }
  return sum / 12;
}
kernel void dissolve(texture2d<float, access::read> a [[texture(0)]],
                     texture2d<float, access::write> dst [[texture(1)]],
                     texture2d<float, access::read> b [[texture(2)]],
                     constant Optics& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  dst.write(normal(b.read(xy), a.read(xy) * p.alpha), xy);
}
kernel void soften(texture2d<float> src [[texture(0)]],
                   texture2d<float, access::write> dst [[texture(1)]],
                   constant Optics& p [[buffer(0)]], constant uint& vertical [[buffer(2)]],
                   uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy)+.5f) / float2(dst.get_width(), dst.get_height());
  float2 step = vertical ? float2(0, p.pixelY) : float2(p.pixelX, 0);
  float4 result = src.read(xy);
  float norm = 1;
  for (uint i = 1; i <= uint(p.radius); ++i) {
    float2 delta = float(i) * step;
    float z = 3.75f * float(i) / p.radius;
    float w = exp(-.5f * z * z);
    result += (src.sample(linear, uv - delta) + src.sample(linear, uv + delta)) * w;
    norm += 2 * w;
  }
  dst.write(result / norm, xy);
}
kernel void bokeh(texture2d<float> src [[texture(0)]],
                  texture2d<float, access::write> dst [[texture(1)]],
                  constant Optics& p [[buffer(0)]], constant float2* taps [[buffer(1)]],
                  uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy)+.5f) / float2(dst.get_width(), dst.get_height());
  if (!p.count) {
    dst.write(src.sample(linear, uv), xy);
    return;
  }
  float4 norm = .4f, sum = 0, peak = 0;
  for (uint i = 0; i < p.count; ++i) {
    float4 c = src.sample(linear, uv + taps[i]);
    float fill = i < p.interior ? p.region : 1.f;
    peak = max(peak, c * (.7f + .3f * fill));
    float4 c4 = (c*c)*(c*c);
    float4 weight = (.4f + 539.45f * c4*c4*c) * fill;
    sum += weight * c;
    norm += weight;
  }
  float4 avg = sum / norm;
  dst.write(mix(avg, peak, saturate(2*avg)), xy);
}
kernel void enlarge(texture2d<float> src [[texture(0)]],
                   texture2d<float, access::write> dst [[texture(1)]],
                   constant Optics& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy)+.5f) / float2(dst.get_width(), dst.get_height());
  dst.write(src.sample(linear, uv), xy);
}
kernel void expose(texture2d<float, access::read> src [[texture(0)]],
                   texture2d<float, access::write> dst [[texture(1)]],
                   constant Optics& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float4 value = src.read(xy);
  value.rgb *= p.exposure;
  dst.write(value, xy);
}
)";

struct ApertureGPU : Compute {
  id<MTLComputePipelineState> combine, blur, iris, enlarge, expose;
  id<MTLRenderPipelineState> motion;
  ApertureGPU() : Compute(source), combine(compile(@"dissolve")), blur(compile(@"soften")),
      iris(compile(@"bokeh")), enlarge(compile(@"enlarge")), expose(compile(@"expose")),
      motion(raster(@"project", @"camera")) {}
};

struct Textures {
  id<MTLTexture> left = nil, right = nil, work = nil, low = nil;
  bool prepare(id<MTLDevice> device, const Sampler& image, const Aperture& params) {
    auto ensure = [&](id<MTLTexture> __strong& tex, NSUInteger w, NSUInteger h, bool shared) {
      if (tex && tex.width == w && tex.height == h) return true;
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                  width:w height:h mipmapped:NO];
      desc.storageMode = shared ? MTLStorageModeShared : MTLStorageModePrivate;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite | MTLTextureUsageRenderTarget;
      tex = [device newTextureWithDescriptor:desc];
      return tex != nil;
    };
    return ensure(left, image.width, image.height, true) && ensure(right, image.width, image.height, true) &&
           ensure(work, image.width, image.height, false) && ensure(low, params.width, params.height, false);
  }
};
}  // namespace

bool renderApertureMetal(const Sampler& image, Pixels a, Pixels b, Output out, const Aperture& params) {
  @autoreleasepool {
    static const ApertureGPU gpu;
    static thread_local Textures t;
    if (!gpu.combine || !gpu.blur || !gpu.iris || !gpu.enlarge || !gpu.expose || !gpu.motion ||
        params.points.size() * sizeof(UV) > 4096 || !t.prepare(gpu.device, image, params)) return false;
    const auto& p = params.settings;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = image.width * 4;
    [t.left replaceRegion:region mipmapLevel:0 withBytes:(p.alpha == 0 ? b : a).data() bytesPerRow:stride];
    auto cmd = [gpu.queue commandBuffer];
    const auto run = [&](id<MTLComputePipelineState> pipeline, id<MTLTexture> src,
                         id<MTLTexture> dst, unsigned axis = 0) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) return false;
      [enc setComputePipelineState:pipeline];
      [enc setTexture:src atIndex:0];
      [enc setTexture:dst atIndex:1];
      [enc setBytes:&p length:sizeof(p) atIndex:0];
      if (pipeline == gpu.combine) [enc setTexture:t.right atIndex:2];
      if (pipeline == gpu.blur) [enc setBytes:&axis length:sizeof(axis) atIndex:2];
      if (pipeline == gpu.iris) {
        UV zero{};
        [enc setBytes:p.count ? params.points.data() : &zero
               length:std::max(1u, p.count) * sizeof(UV) atIndex:1];
      }
      Compute::dispatch(enc, dst.width, dst.height);
      return true;
    };
    auto src = t.left;
    if (p.alpha > 0 && p.alpha < 1) {
      [t.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:stride];
      if (!run(gpu.combine, t.left, t.work)) return false;
      src = t.work;
    }
    // Each pass writes a separate RGBA8 target. Moving exposure before
    // upsampling changes the rounding of high-contrast highlights.
    if (!run(gpu.blur, src, t.right, 1) || !run(gpu.blur, t.right, t.left) ||
        !run(gpu.iris, t.left, t.low) || !run(gpu.enlarge, t.low, t.work) ||
        !run(gpu.expose, t.work, t.right)) return false;
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = t.left;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto encoder = [cmd renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setRenderPipelineState:gpu.motion];
    [encoder setFragmentTexture:t.right atIndex:0];
    [encoder setFragmentBytes:&p length:sizeof(p) atIndex:0];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
    [encoder endEncoding];
    if (!Compute::complete(cmd)) return false;
    [t.left getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
