#include "ae-window-projection.hpp"
#include "ae-metal.hpp"
#include <type_traits>

namespace qcut::transitions::ae {
namespace {
NSString* const windowShaders = @R"(
struct Camera { float4x4 view, projection; float radius, feather; };
struct Vertex { float4 position [[position]]; float2 uv; };

vertex Vertex panelVertex(uint id [[vertex_id]]) {
  const uint i = id ^ 1;
  const float2 uv = float2(i & 1, i / 2);
  return {float4(2 * uv - 1, 0, 1), uv};
}

kernel void rounded(texture2d<float,access::read> src [[texture(0)]],
                    texture2d<float,access::write> dst [[texture(1)]],
                    constant Camera& p [[buffer(0)]],uint2 pos [[thread_position_in_grid]]) {
  uint2 size(src.get_width(),src.get_height());
  if (any(pos >= size)) return;
  float2 center = float2(size) * .5f;
  float2 d = abs(float2(pos) + .5f - center) - (center - p.radius);
  float inset = p.radius - length(max(d, 0.f)) - min(max(d.x, d.y), 0.f);
  float weight = smoothstep(min(p.feather,0.f),max(p.feather,0.f),inset);
  dst.write(src.read(pos)*weight,pos);
}

// Barycentric coordinates relative to the first vertex.
float2 hit(float3 start, float3 b, float3 c, float3 ray) {
 const float3 u=b-start, v=c-start, d=cross(ray,v);
 const float det=dot(u,d);
 const float3 side=cross(-start,u);
 return float2(dot(-start,d),dot(ray,side))/det;
}
float2 project(float2 uv,constant Camera& p) {
 // Folding the transforms into a single scale changes edge ownership.
 const float4 unprojected=p.projection*float4(2*uv-1,0,1);
 const float3 ray=fast::normalize(unprojected.xyz/unprojected.w);
 // The triangles overlap by ten float steps along the diagonal.
 const float extent = 10, overlap = 10.0000095367431640625;
 const float3 A=(p.view*float4(-extent,-extent,0,1)).xyz;
 const float3 B=(p.view*float4(overlap,-extent,0,1)).xyz;
 const float3 C=(p.view*float4(-extent,overlap,0,1)).xyz;
 const float3 D=(p.view*float4(extent,extent,0,1)).xyz;
 const float3 E=(p.view*float4(-overlap,extent,0,1)).xyz;
 const float3 F=(p.view*float4(extent,-overlap,0,1)).xyz;
 const float2 a=hit(A,B,C,ray);
 const float2 b=hit(E,F,D,ray);
 const float2 u=float2(-4.5)*(1-a.x-a.y)+float2(5.5,-4.5)*a.x+float2(-4.5,5.5)*a.y;
 const float2 v=float2(-4.5,5.5)*(1-b.x-b.y)+float2(5.5,-4.5)*b.x+float2(5.5)*b.y;
 return a.x+a.y<=1 ? u : v;
}
fragment float4 panelFragment(Vertex in [[stage_in]],constant Camera& p [[buffer(0)]],
                             texture2d<float> src [[texture(0)]],
                             texture2d<float,access::read> back [[texture(1)]],
                             constant uint& first [[buffer(1)]]) {
  float2 uv = project(in.uv,p);
  float4 layer=src.sample(linear,float2(uv.x,1-uv.y));
  float4 base=first ? float4(0) : back.read(uint2(in.position.xy));
  if(any(uv<0)||any(uv>1))return base;
  return normal(base,layer);
}

struct Screen {
  float4x4 view, projection;
  float4 crop, transform;
  float opacity, reveal;
  uint full, second, overlay;
};

kernel void cropScreen(texture2d<float> src [[texture(0)]],
                       texture2d<float, access::write> dst [[texture(1)]],
                       constant Screen& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  const uint2 size(dst.get_width(), dst.get_height());
  if (any(xy >= size)) return;
  constexpr sampler mirror(coord::normalized, address::mirrored_repeat, filter::linear);
  const float2 uv = (float2(xy) + .5f) / float2(size);
  const float2 d = float2(uv.x, 1 - uv.y) - p.crop.xy;
  const float c = p.transform.x, s = p.transform.y, ratio = p.transform.w;
  const float2 crop = p.crop.zw + float2(c*d.x - s*d.y/ratio, c*d.y + s*d.x*ratio) / p.transform.z;
  dst.write(src.sample(mirror, float2(crop.x, 1 - crop.y)), xy);
}

// A rejected winding must not contribute UVs to the other half of the card.
float2 screenHit(float3 a, float3 b, float3 c, float3 ray) {
  const float3 ab = b - a;
  const float3 projected = cross(ray, c - a);
  const float area = dot(ab, projected);
  if (area <= 1e-7f) return -1;
  const float u = dot(projected, -a) / area;
  if (u < 0 || u > 1) return -1;
  const float v = dot(ray, cross(-a, ab)) / area;
  if (v < 0 || u + v > 1) return -1;
  return float2(u, v);
}

float2 panelUV(float2 uv, constant Screen& p) {
  const float4 camera = p.projection * float4(uv * 2 - 1, 0, 1);
  const float3 ray = fast::normalize(camera.xyz / camera.w);
  // Padding is in camera space for these panels. The two sides of a
  // tilted panel can leave an uncovered sliver along the shared diagonal.
  const float3 low = (p.view * float4(-10, -10, 0, 1)).xyz;
  const float3 high = (p.view * float4(10, 10, 0, 1)).xyz;
  const float3 left = (p.view * float4(-10, 10, 0, 1)).xyz;
  const float3 right = (p.view * float4(10, -10, 0, 1)).xyz;
  const float3 xPad(1e-5f, 0, 0), yPad(0, 1e-5f, 0);
  const float2 ll(-4.5f, -4.5f), lr(5.5f, -4.5f), ul(-4.5f, 5.5f), ur(5.5f, 5.5f);
  const float2 a = screenHit(low, right + xPad, left + yPad, ray);
  if (a.x >= 0) return ll * (1 - a.x - a.y) + lr * a.x + ul * a.y;
  const float2 b = screenHit(left - xPad, right - yPad, high, ray);
  if (b.x >= 0) return ul * (1 - b.x - b.y) + lr * b.x + ur * b.y;
  const float2 c = screenHit(low, left + yPad, right + xPad, ray);
  if (c.x >= 0) return ll * (1 - c.x - c.y) + ul * c.x + lr * c.y;
  const float2 d = screenHit(left - xPad, high, right - yPad, ray);
  if (d.x >= 0) return ul * (1 - d.x - d.y) + ur * d.x + lr * d.y;
  return -1;
}


fragment float4 screenFragment(Vertex in [[stage_in]],constant Screen& p [[buffer(0)]],
                                texture2d<float> src [[texture(0)]],
                                texture2d<float, access::read> prev [[texture(1)]],
                                constant uint& first [[buffer(1)]]) {
  const float4 back = first ? float4(0,0,0,p.overlay ? 0.f : 1.f) : prev.read(uint2(in.position.xy));
  const float2 uv = panelUV(in.uv,p);
  if (!all(uv >= 0 && uv <= 1)) return back;
  const float depth = p.view[3].z + dot(2*uv-1, float2(p.view[0].z,p.view[1].z));
  if (depth >= 0) return back;
  const float4 layer = src.sample(linear,float2(uv.x,1-uv.y)) * p.opacity;
  return p.full ? mix(layer, back, p.reveal) : normal(back, layer);
}

)";

struct PanelGPU : Compute {
  id<MTLComputePipelineState> mask, crop;
  id<MTLRenderPipelineState> card, screen;
  PanelGPU()
      : Compute(windowShaders),
        mask(compile(@"rounded")), crop(compile(@"cropScreen")),
        card(raster(@"panelVertex", @"panelFragment")),
        screen(raster(@"panelVertex", @"screenFragment")) {}
};
const PanelGPU& panelPipelines() {
  static const PanelGPU gpu;
  return gpu;
}
}  // namespace

struct PanelRenderer::Textures {
  id<MTLTexture> a, b, rounded, prev, next;
  Textures(id<MTLDevice> device, const Sampler& size) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                   width:size.width
                                                                  height:size.height
                                                               mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    a = [device newTextureWithDescriptor:desc];
    b = [device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    rounded = [device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    prev = [device newTextureWithDescriptor:desc];
    next = [device newTextureWithDescriptor:desc];
    if (!a || !b || !rounded || !prev || !next)
      throw std::runtime_error("Cannot allocate panel textures");
  }
};

bool PanelRenderer::render(const Sampler& size, Pixels a, Pixels b, Output out,
                           std::span<const OrbitPanel> panels) {
  return compose(size, a, b, out, panels);
}

bool PanelRenderer::renderScreens(const Sampler& size, Pixels a, Pixels b, Output out,
                                   std::span<const ScreenPanel> panels) {
  return compose(size, a, b, out, panels);
}

template <class Layer>
bool PanelRenderer::compose(const Sampler& size, Pixels a, Pixels b, Output out,
                            std::span<const Layer> panels) {
  constexpr bool screen = std::is_same_v<Layer, ScreenPanel>;
  size.validate(a, b, out, 0);
  @autoreleasepool {
    const auto& gpu = panelPipelines();
    auto preparePipeline = screen ? gpu.crop : gpu.mask;
    auto compositePipeline = screen ? gpu.screen : gpu.card;
    if (!preparePipeline || !compositePipeline || panels.empty()) return false;
    if (textures_.use_count() != 1 || textures_->a.width != size.width ||
        textures_->a.height != size.height)
      textures_ = std::make_shared<Textures>(gpu.device, size);
    auto& f = *textures_;
    const auto region = MTLRegionMake2D(0, 0, size.width, size.height);
    [f.a replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:size.width * 4];
    [f.b replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:size.width * 4];
    auto command = [gpu.queue commandBuffer];
    unsigned first = 1;
    for (const auto& panel : panels) {
      const auto camera = [&] {
        if constexpr (screen) return panel;
        else return PanelCamera(size, panel);
      }();
      auto src = panel.second ? f.b : f.a;
      bool prepare = true;
      if constexpr (screen) prepare = !panel.full && !panel.overlay;
      if (prepare) {
        auto mask = [command computeCommandEncoder];
        if (!mask) throw std::runtime_error("Cannot prepare panel");
        [mask setComputePipelineState:preparePipeline];
        [mask setTexture:src atIndex:0];
        [mask setTexture:f.rounded atIndex:1];
        [mask setBytes:&camera length:sizeof(camera) atIndex:0];
        Compute::dispatch(mask, size.width, size.height);
        src = f.rounded;
      }
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = f.next;
      pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto enc = [command renderCommandEncoderWithDescriptor:pass];
      if (!enc) throw std::runtime_error("Cannot encode projected panel");
      [enc setRenderPipelineState:compositePipeline];
      [enc setFragmentBytes:&camera length:sizeof(camera) atIndex:0];
      [enc setFragmentBytes:&first length:sizeof(first) atIndex:1];
      [enc setFragmentTexture:src atIndex:0];
      [enc setFragmentTexture:f.prev atIndex:1];
      [enc drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
      [enc endEncoding];
      first = 0;
      std::swap(f.next, f.prev);
    }
    if (!Compute::complete(command)) throw std::runtime_error("Panel rendering failed");
    [f.prev getBytes:out.data() bytesPerRow:size.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
