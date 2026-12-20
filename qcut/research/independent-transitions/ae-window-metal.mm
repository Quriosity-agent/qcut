#include "ae-window-projection.hpp"
#include "ae-metal.hpp"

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

// Barycentric ray/triangle intersection. The panels stay parallel to the image plane.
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
)";

struct PanelGPU : Compute {
  id<MTLComputePipelineState> mask;
  id<MTLRenderPipelineState> card;
  PanelGPU()
      : Compute(windowShaders),
        mask(compile(@"rounded")),
        card(raster(@"panelVertex", @"panelFragment")) {}
};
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
  size.validate(a, b, out, 0);
  @autoreleasepool {
    static const PanelGPU gpu;
    if (!gpu.mask || !gpu.card || panels.empty()) return false;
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
      const PanelCamera camera(size, panel);
      auto src = panel.second ? f.b : f.a;
      auto mask = [command computeCommandEncoder];
      if (!mask) throw std::runtime_error("Cannot encode panel mask");
      [mask setComputePipelineState:gpu.mask];
      [mask setTexture:src atIndex:0];
      [mask setTexture:f.rounded atIndex:1];
      [mask setBytes:&camera length:sizeof(camera) atIndex:0];
      Compute::dispatch(mask, size.width, size.height);
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = f.next;
      pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto enc = [command renderCommandEncoderWithDescriptor:pass];
      if (!enc) throw std::runtime_error("Cannot encode projected panel");
      [enc setRenderPipelineState:gpu.card];
      [enc setFragmentBytes:&camera length:sizeof(camera) atIndex:0];
      [enc setFragmentBytes:&first length:sizeof(first) atIndex:1];
      [enc setFragmentTexture:f.rounded atIndex:0];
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
