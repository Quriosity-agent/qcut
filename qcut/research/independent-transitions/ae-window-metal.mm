#include "ae-corner-pin.hpp"
#include "ae-halftone.hpp"
#include "ae-window-projection.hpp"
#include "ae-metal.hpp"
#include <type_traits>

namespace qcut::transitions::ae {
namespace {
NSString* const windowShaders = @R"(
struct Camera { float4x4 view, projection; float radius, feather; };
struct Vertex { float4 position [[position]]; float2 uv; };

float2 panelTexCoord(uint id) {
  const uint i = id ^ 1;
  return float2(i & 1, i / 2);
}

vertex Vertex panelVertex(uint id [[vertex_id]]) {
  const float2 uv = panelTexCoord(id);
  return {float4(2 * uv - 1, 0, 1), uv};
}

vertex Vertex bottomVertex(uint id [[vertex_id]]) {
  const float2 uv = panelTexCoord(id);
  return {float4((2 * uv - 1) * float2(1, -1), 0, 1), uv};
}

kernel void rounded(texture2d<float,access::read> src [[texture(0)]],
                    texture2d<float,access::write> dst [[texture(1)]],
                    constant Camera& p [[buffer(0)]],uint2 pos [[thread_position_in_grid]]) {
  uint2 size(src.get_width(),src.get_height());
  if (any(pos >= size)) return;
  float2 center = float2(size) * .5f;
  float2 d = abs(float2(pos) + .5f - center) - (center - p.radius);
  float inset = p.radius - length(max(d, 0.f)) - min(max(d.x, d.y), 0.f);
  float weight = smoothstep(min(p.feather, 0.f), max(p.feather, 0.f), inset);
  dst.write(src.read(pos) * weight, pos);
}

struct PanelCorners {
  float3 lowerLeft, upperRight;
  float3 leftY, rightX, leftX, rightY;
};

// The two triangles expand toward one another along different axes.
// Local padding is ten float steps. Padding after projection can expose
// a narrow gap along a tilted panel's diagonal.
template <bool local>
PanelCorners panelCorners(constant float4x4& view) {
  PanelCorners corners;
  corners.lowerLeft = (view * float4(-10, -10, 0, 1)).xyz;
  corners.upperRight = (view * float4(10, 10, 0, 1)).xyz;
  if constexpr (local) {
    constexpr float extent = 10.00001f;
    corners.leftY = (view * float4(-10, extent, 0, 1)).xyz;
    corners.rightX = (view * float4(extent, -10, 0, 1)).xyz;
    corners.leftX = (view * float4(-extent, 10, 0, 1)).xyz;
    corners.rightY = (view * float4(10, -extent, 0, 1)).xyz;
  } else {
    const float3 left = (view * float4(-10, 10, 0, 1)).xyz;
    const float3 right = (view * float4(10, -10, 0, 1)).xyz;
    const float3 xPad(1e-5f, 0, 0), yPad(0, 1e-5f, 0);
    corners.leftY = left + yPad;
    corners.rightX = right + xPad;
    corners.leftX = left - xPad;
    corners.rightY = right - yPad;
  }
  return corners;
}

float3 panelRay(float2 uv, constant float4x4& projection) {
  const float4 camera = projection * float4(uv * 2 - 1, 0, 1);
  return fast::normalize(camera.xyz / camera.w);
}

float2 interpolateUV(float2 origin, float2 first, float2 second, float2 weights) {
  return origin * (1 - weights.x - weights.y) + first * weights.x + second * weights.y;
}

float2 planeHit(float3 start, float3 first, float3 second, float3 ray) {
  const float3 edge = first - start;
  const float3 projected = cross(ray, second - start);
  const float area = dot(edge, projected);
  return float2(dot(-start, projected), dot(ray, cross(-start, edge))) / area;
}

// Rounded windows always face the camera. Only the diagonal decides
// which half owns a point inside the card.
float2 project(float2 uv, constant Camera& p) {
  const float3 ray = panelRay(uv, p.projection);
  const auto corners = panelCorners<true>(p.view);
  const float2 lower = planeHit(corners.lowerLeft, corners.rightX, corners.leftY, ray);
  const float2 upper = planeHit(corners.leftX, corners.rightY, corners.upperRight, ray);
  const float2 lowerUV = interpolateUV(float2(-4.5), float2(5.5, -4.5), float2(-4.5, 5.5), lower);
  const float2 upperUV = interpolateUV(float2(-4.5, 5.5), float2(5.5, -4.5), float2(5.5), upper);
  return lower.x + lower.y <= 1 ? lowerUV : upperUV;
}

fragment float4 panelFragment(Vertex in [[stage_in]], constant Camera& p [[buffer(0)]],
                              texture2d<float> src [[texture(0)]],
                              texture2d<float, access::read> back [[texture(1)]],
                              constant uint& first [[buffer(1)]]) {
  const float2 uv = project(in.uv, p);
  const float4 layer = src.sample(linear, float2(uv.x, 1 - uv.y));
  const float4 base = first ? float4(0) : back.read(uint2(in.position.xy));
  if (any(uv < 0) || any(uv > 1)) return base;
  return normal(base, layer);
}

struct Screen {
  float4x4 view, projection;
  float4 crop, transform;
  float opacity, reveal;
  uint full, second, overlay, localPadding, white, mirror, bottomTexture;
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
float2 screenHit(float3 start, float3 first, float3 second, float3 ray) {
  const float3 edge = first - start;
  const float3 projected = cross(ray, second - start);
  const float area = dot(edge, projected);
  if (area <= 1e-7f) return -1;
  const float u = dot(projected, -start) / area;
  if (u < 0 || u > 1) return -1;
  const float v = dot(ray, cross(-start, edge)) / area;
  if (v < 0 || u + v > 1) return -1;
  return float2(u, v);
}

// Negative UVs are valid inside the padded region of a mirrored card.
struct PanelHit {
  float2 uv;
  bool covered;
};

template <bool local>
PanelHit panelUV(float2 uv, constant Screen& p) {
  const float3 ray = panelRay(uv, p.projection);
  const auto corners = panelCorners<local>(p.view);
  const float2 ll(-4.5f, -4.5f), lr(5.5f, -4.5f), ul(-4.5f, 5.5f), ur(5.5f, 5.5f);
  const float2 frontLower = screenHit(corners.lowerLeft, corners.rightX, corners.leftY, ray);
  if (frontLower.x >= 0) return {interpolateUV(ll, lr, ul, frontLower), true};
  const float2 frontUpper = screenHit(corners.leftX, corners.rightY, corners.upperRight, ray);
  if (frontUpper.x >= 0) return {interpolateUV(ul, lr, ur, frontUpper), true};
  const float2 backLower = screenHit(corners.lowerLeft, corners.leftY, corners.rightX, ray);
  if (backLower.x >= 0) return {interpolateUV(ll, ul, lr, backLower), true};
  const float2 backUpper = screenHit(corners.leftX, corners.upperRight, corners.rightY, ray);
  if (backUpper.x >= 0) return {interpolateUV(ul, ur, lr, backUpper), true};
  return {float2(0), false};
}

fragment float4 screenFragment(Vertex in [[stage_in]], constant Screen& p [[buffer(0)]],
                               texture2d<float> src [[texture(0)]],
                               texture2d<float, access::read> prev [[texture(1)]],
                               constant uint& first [[buffer(1)]]) {
  const float4 back = first ? float4(0, 0, 0, p.overlay ? 0.f : 1.f) : prev.read(uint2(in.position.xy));
  const PanelHit hit = p.localPadding ? panelUV<true>(in.uv, p) : panelUV<false>(in.uv, p);
  if (!hit.covered) return back;
  float2 uv = hit.uv;
  if (p.mirror) {
    const float2 d = uv - 1;
    uv = abs(d - 2 * floor(d / 2) - 1);
  }
  if (!all(uv >= 0 && uv <= 1)) return back;
  const float depth = p.view[3].z + dot(2 * uv - 1, float2(p.view[0].z, p.view[1].z));
  if (depth >= 0) return back;
  if (p.bottomTexture) {
    // Half-subtexel ties belong to the source texture before the Y flip.
    float lattice = src.get_height() * 256.f;
    uv.y = floor(uv.y * lattice + .5f) / lattice;
  }
  const float4 layer = src.sample(linear, float2(uv.x, 1 - uv.y)) * p.opacity;
  if (p.white) return normal(back, layer.aaaa);
  return p.full ? mix(layer, back, p.reveal) : normal(back, layer);
}

)";

struct PanelGPU : Compute {
  id<MTLComputePipelineState> mask, crop;
  id<MTLRenderPipelineState> card, screen, bottomScreen;
  PanelGPU()
      : Compute(windowShaders),
        mask(compile(@"rounded")), crop(compile(@"cropScreen")),
        card(raster(@"panelVertex", @"panelFragment")),
        screen(raster(@"panelVertex", @"screenFragment")),
        bottomScreen(raster(@"bottomVertex", @"screenFragment")) {}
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

template <class Element>
static void flipPaperRows(const Sampler& size, std::span<Element> output, size_t stride) {
  for (size_t y = 0; y < size.height / 2; ++y) {
    auto row = output.begin() + y * stride;
    std::swap_ranges(row, row + stride, output.begin() + (size.height - 1 - y) * stride);
  }
}

bool PanelRenderer::render(const Sampler& size, Pixels a, Pixels b, Output out,
                           std::span<const OrbitPanel> panels) {
  return compose(size, a, b, out, panels);
}

bool PanelRenderer::renderOver(const Sampler& size, Pixels front, Output back, ScreenPanel panel) {
  panel.overlay = 1;
  panel.second = panel.full = 0;
  return compose<ScreenPanel>(size, front, back, back, {&panel, 1}, true);
}

bool PanelRenderer::renderScreens(const Sampler& size, Pixels a, Pixels b, Output out,
                                   std::span<const ScreenPanel> panels, bool bottomUp) {
  return compose(size, a, b, out, panels, false, bottomUp);
}

template <class Layer>
bool PanelRenderer::compose(const Sampler& size, Pixels a, Pixels b, Output out,
                            std::span<const Layer> panels, bool over, bool bottomUp) {
  constexpr bool screen = std::is_same_v<Layer, ScreenPanel>;
  size.validate(a, b, out, 0);
  @autoreleasepool {
    const auto& gpu = panelPipelines();
    auto preparePipeline = screen ? gpu.crop : gpu.mask;
    auto compositePipeline = screen ? gpu.screen : gpu.card;
    if (bottomUp) compositePipeline = gpu.bottomScreen;
    if (!preparePipeline || !compositePipeline || panels.empty()) return false;
    if (textures_.use_count() != 1 || textures_->a.width != size.width ||
        textures_->a.height != size.height)
      textures_ = std::make_shared<Textures>(gpu.device, size);
    auto& f = *textures_;
    const auto region = MTLRegionMake2D(0, 0, size.width, size.height);
    [f.a replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:size.width * 4];
    auto background = over ? f.prev : f.b;
    [background replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:size.width * 4];
    auto command = [gpu.queue commandBuffer];
    unsigned first = !over;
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
    // Flipping the interpolated UV instead shifts a few taps across ink boundaries.
    if (bottomUp) flipPaperRows(size, out, 4 * size.width);
    return true;
  }
}

// Restrict the draw to one row. On a quarter turn the two triangles can
// disagree on the sign of a varying that lands exactly on a texel center.
namespace {
struct FilmEdgeGPU : Compute {
  id<MTLRenderPipelineState> pipeline;

  FilmEdgeGPU()
      : Compute(@R"(
struct Boundary {
  float4 position [[position]];
  float edge;
};

vertex Boundary filmVertex(uint index [[vertex_id]], constant float4& extent [[buffer(0)]]) {
  const uint i = index ^ 1;
  const float2 uv(i & 1, i / 2);
  const float2 point = (uv - .5f) * extent.xy * 1.25f;
  const float angle = extent.z * (M_PI_F / 180.f);
  const float edge = dot(float2(cos(angle), sin(angle)), point) / extent.y + .5f;
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, 0, 1), edge};
}

fragment float filmFragment(Boundary in [[stage_in]]) {
  return in.edge >= 0 && in.edge <= 1 ? 1.f : 0.f;
}
)"),
        pipeline(raster(@"filmVertex", @"filmFragment", nil, MTLPixelFormatInvalid, 1,
                        MetalBlend::Replace, MTLPixelFormatR8Unorm)) {}
};
}  // namespace

bool projectedFilmEdge(const Sampler& size, float width, float height, Output coverage) {
  if (size.height % 10 != 5 || coverage.size() != size.width) return false;
  @autoreleasepool {
    static const FilmEdgeGPU gpu;
    if (!gpu.pipeline) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatR8Unorm
                                                                   width:size.width
                                                                  height:size.height
                                                               mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget;
    auto target = [gpu.device newTextureWithDescriptor:desc];
    auto command = [gpu.queue commandBuffer];
    if (!target || !command) return false;
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = target;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto encoder = [command renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    const std::array<float, 4> extent{width, height, -90.f, 0};
    const auto y = size.height - 1 - size.height / 10;
    [encoder setRenderPipelineState:gpu.pipeline];
    [encoder setVertexBytes:extent.data() length:sizeof(extent) atIndex:0];
    [encoder setScissorRect:MTLScissorRect{0, y, size.width, 1}];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [encoder endEncoding];
    if (!Compute::complete(command)) return false;
    [target getBytes:coverage.data() bytesPerRow:size.width
          fromRegion:MTLRegionMake2D(0, y, size.width, 1) mipmapLevel:0];
    return true;
  }
}

namespace {
class DotGridGPU : public Compute {
 public:
  id<MTLRenderPipelineState> dots, labels, halftone;
  DotGridGPU()
      : Compute(@R"(
struct Paper { float2 size; float frequency, angle; uint invert; float width, softness; uint negative; };
struct SamplePoint { float4 position [[position]]; float2 uv; };

vertex SamplePoint paperVertex(uint id [[vertex_id]], constant Paper& p [[buffer(0)]]) {
  const uint i = id ^ 1;
  const float2 uv = float2(i & 1, i / 2);
  float2 clip = uv * 2 - 1;
  if (p.invert) clip.y = -clip.y;
  return {float4(clip, 0, 1), uv};
}

struct Pin { packed_float3 u, v, w; };

fragment uint panelIndex(SamplePoint in [[stage_in]], constant Pin* panels [[buffer(1)]],
                         constant uint& count [[buffer(2)]]) {
  const float3 point(in.uv, 1);
  for (uint i = 0; i < count; ++i) {
    const float3x3 m = transpose(float3x3(float3(panels[i].u), float3(panels[i].v),
                                         float3(panels[i].w)));
    const float3 projected = m * point;
    const float2 uv = projected.xy / projected.z;
    if (all(uv >= 0) && all(uv <= 1)) return i;
  }
  return count;
}

float screenRadius(float2 uv, constant Paper& p) {
  const float angle = p.angle * .01745329252f;
  const float c = cos(angle), s = sin(angle);
  const float2 local = (uv - .5f) * float2(p.size.x / p.size.y, 1);
  const float2 screen = float2x2(float2(c, s), float2(-s, c)) * local;
  const float2 tiled = (1 + screen * float2(p.width, 1)) * p.frequency;
  return length(fract(tiled) - .5f);
}

fragment float paperRadius(SamplePoint in [[stage_in]], constant Paper& p [[buffer(0)]]) {
  return screenRadius(in.uv, p);
}

fragment float4 halftone(SamplePoint in [[stage_in]], constant Paper& p [[buffer(0)]],
                         texture2d<float> image [[texture(0)]]) {
  if (p.invert) return image.sample(linear, float2(in.uv.x, 1 - in.uv.y));
  const float4 ink = image.sample(linear, in.uv);
  const float luma = dot(ink.rgb / max(ink.a, .001f), float3(.299f, .587f, .114f));
  const float radius = screenRadius(in.uv, p);
  const float threshold = p.negative ? luma + radius - .9f : luma - radius - .1f;
  const float tone = p.softness > 0 ? smoothstep(-p.softness, p.softness, threshold)
                                    : step(0.f, threshold);
  return float4(float3(tone), 1) * ink.a;
}
)"),
        dots(raster(@"paperVertex", @"paperRadius", nil, MTLPixelFormatInvalid, 1,
                    MetalBlend::Replace, MTLPixelFormatR32Float)),
        labels(raster(@"paperVertex", @"panelIndex", nil, MTLPixelFormatInvalid, 1,
                      MetalBlend::Replace, MTLPixelFormatR8Uint)),
        halftone(raster(@"paperVertex", @"halftone")) {}
};

struct Paper {
  float size[2], frequency, angle;
  unsigned invert;
  float width, softness = 0;
  unsigned negative = 0;
};

const DotGridGPU& dotGridGPU() {
  static const DotGridGPU gpu;
  return gpu;
}

bool encodePaper(id<MTLCommandBuffer> command, id<MTLRenderPipelineState> pipeline,
                 id<MTLTexture> texture, const Paper& paper, std::span<const CornerPin> panels,
                 id<MTLTexture> input = nil) {
  auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
  pass.colorAttachments[0].texture = texture;
  pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
  pass.colorAttachments[0].storeAction = MTLStoreActionStore;
  auto encoder = [command renderCommandEncoderWithDescriptor:pass];
  if (!encoder) return false;
  [encoder setRenderPipelineState:pipeline];
  [encoder setVertexBytes:&paper length:sizeof(paper) atIndex:0];
  if (panels.empty()) {
    [encoder setFragmentBytes:&paper length:sizeof(paper) atIndex:0];
  } else {
    static_assert(sizeof(CornerPin) == 9 * sizeof(float));
    const unsigned count = panels.size();
    [encoder setFragmentBytes:panels.data() length:panels.size_bytes() atIndex:1];
    [encoder setFragmentBytes:&count length:sizeof(count) atIndex:2];
  }
  if (input) [encoder setFragmentTexture:input atIndex:0];
  [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
  [encoder endEncoding];
  return true;
}

template <class Element>
bool renderPaper(const Sampler& size, const Paper& paper, std::span<const CornerPin> panels,
                 std::span<Element> output) {
  if (output.size() != size.width * size.height) return false;
  @autoreleasepool {
    const auto& gpu = dotGridGPU();
    const auto pipeline = panels.empty() ? gpu.dots : gpu.labels;
    if (!pipeline) return false;
    auto format = panels.empty() ? MTLPixelFormatR32Float : MTLPixelFormatR8Uint;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:format
                                                                   width:size.width
                                                                  height:size.height
                                                               mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget;
    auto texture = [gpu.device newTextureWithDescriptor:desc];
    auto command = [gpu.queue commandBuffer];
    if (!texture || !command) return false;
    if (!encodePaper(command, pipeline, texture, paper, panels)) return false;
    if (!Compute::complete(command)) return false;
    [texture getBytes:output.data() bytesPerRow:size.width * sizeof(Element)
           fromRegion:MTLRegionMake2D(0, 0, size.width, size.height) mipmapLevel:0];
    if (paper.invert) flipPaperRows(size, output, size.width);
    return true;
  }
}
}  // namespace

bool projectedDots(const Sampler& size, Pixels src, Output output, const Sampler& reduced,
                   float frequency, float angle, float softness, bool inverse) {
  if (src.size() != size.width * size.height * 4 || output.size() != src.size()) return false;
  @autoreleasepool {
    const auto& gpu = dotGridGPU();
    if (!gpu.halftone) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                   width:size.width height:size.height mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget | MTLTextureUsageShaderRead;
    auto full = [gpu.device newTextureWithDescriptor:desc];
    desc.width = reduced.width;
    desc.height = reduced.height;
    auto small = [gpu.device newTextureWithDescriptor:desc];
    auto command = [gpu.queue commandBuffer];
    if (!full || !small || !command) return false;
    const auto frame = MTLRegionMake2D(0, 0, size.width, size.height);
    [full replaceRegion:frame mipmapLevel:0 withBytes:src.data() bytesPerRow:size.width * 4];
    // The reduced RGBA8 plate is bottom-up. Flipping UVs in the second
    // pass would move a few texels across interpolation boundaries.
    Paper paper{{float(size.width), float(size.height)}, frequency, angle, 1, 1, softness, inverse};
    if (!encodePaper(command, gpu.halftone, small, paper, {}, full)) return false;
    paper.invert = 0;
    if (!encodePaper(command, gpu.halftone, full, paper, {}, small) || !Compute::complete(command))
      return false;
    [full getBytes:output.data() bytesPerRow:size.width * 4 fromRegion:frame mipmapLevel:0];
    return true;
  }
}

bool projectedDotRadius(const Sampler& size, float frequency, float angle, bool invert,
                           std::span<float> output) {
  const Paper paper{{float(size.width), float(size.height)}, frequency, angle, invert, 1};
  return renderPaper(size, paper, {}, output);
}

bool projectedPanelLabels(const Sampler& size, std::span<const CornerPin> panels, Output output) {
  // setFragmentBytes accepts a single inline packet of at most 4 KiB.
  if (panels.empty() || panels.size_bytes() > 4096) return false;
  const Paper paper{{float(size.width), float(size.height)}, 0, 0, 1, 1};
  return renderPaper(size, paper, panels, output);
}
}  // namespace qcut::transitions::ae
