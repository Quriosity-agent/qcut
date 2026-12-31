#include "box-raster.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::depth {
namespace {

struct DrawStyle {
  float x = 1, y = 1, z = 1;
  unsigned vertexUV = 0, gridUV = 0, flash = 0, folded = 0;
  unsigned columns = 0, blocks = 0, rolling = 0, glint = 0;
};
static_assert(sizeof(DrawStyle) == 44);

DrawStyle styleFor(BoxRaster::Material mode) {
  using enum BoxRaster::Material;
  switch (mode) {
    case Blocks: return {.gridUV = 1, .blocks = 1};
    case Cards: return {.x = 10, .y = 10, .z = .001f, .gridUV = 1};
    case Columns: return {.z = 4, .vertexUV = 1, .gridUV = 1, .columns = 1};
    case Flash: return {.flash = 1};
    case Folded: return {.x = 10.f / 3, .y = 10.f / 3, .z = 0, .gridUV = 1, .folded = 1};
    case Glint: return {.x = 10, .y = 10, .z = .01f, .gridUV = 1, .glint = 1};
    case Pivot: return {.x = 10, .y = 10, .z = 10, .gridUV = 1};
    case Planes: return {.vertexUV = 1};
    case Rolling: return {.gridUV = 1, .rolling = 1};
    case ThinPanels: return {10, 10, .001f};
    case TileGrid: return {.gridUV = 1};
    case Tumble: return {.z = 0, .gridUV = 1};
    default: return {};
  }
}

NSString* const source = @R"(
struct DrawStyle {
  float x, y, z;
  uint vertexUV, gridUV, flash, folded;
  uint columns, blocks, rolling, glint;
};
struct Box {
  float4x4 clip;
  float4 uv;
  float4 material;
};
struct Surface {
  float4 position [[position]];
  float2 uv;
  uint instance [[flat]];
  uint face [[flat]];
};

vertex Surface boxVertex(uint index [[vertex_id]], uint instance [[instance_id]],
                         constant Box* boxes [[buffer(0)]], constant uint& invertViewport [[buffer(1)]],
                         constant DrawStyle& style [[buffer(2)]]) {
  // Keep the face diagonals stable. Depth ties on a shared edge go to the first triangle.
  constexpr uint corner[] = {0, 2, 1, 2, 3, 1};
  uint face = index / 6;
  // On the alternate box mesh the second floor triangle begins at the shared corner.
  // A cyclic permutation changes clipped depth ties even though winding stays the same.
  constexpr uint floorCorner[] = {0, 2, 1, 1, 2, 3};
  uint c = face == 2 && boxes[instance].material.w > 0 ? floorCorner[index % 6] : corner[index % 6];
  constexpr uint foldedCorner[] = {0, 1, 3, 0, 3, 2};
  if (style.folded) c = foldedCorner[index % 6];
  float x = (c & 2) ? .5f : -.5f, y = (c & 1) ? .5f : -.5f;
  float3 p;
  float2 tex;
  switch (face) {
    case 0: p = float3(.5f, y, -x); tex = float2(x, y); break;
    case 1: p = float3(-.5f, -y, -x); tex = float2(-x, -y); break;
    case 2: p = float3(y, -.5f, -x); tex = float2(y, -x); break;
    case 3: p = float3(-y, .5f, -x); tex = float2(-y, x); break;
    case 4: p = float3(y, -x, .5f); tex = float2(y, -x); break;
    default: p = float3(y, x, -.5f); tex = float2(-y, x);
  }
  // Folding this scale into the matrix changes front/back depth ties.
  float3 scale(style.x, style.y, style.z);
  if (style.flash && instance == 1) scale = float3(10, 10, .001f);
  if (style.blocks) scale = boxes[instance].material.x == 0 ? float3(20, 20, 0) : float3(5);
  p *= scale;
  float4 clip = boxes[instance].clip * float4(p, 1);
  if (!invertViewport) clip.y = -clip.y;
  clip.z = (clip.z + clip.w) * .5f;
  float2 uv = tex + .5f;
  // Plane meshes carry the crop on the vertices, before perspective interpolation.
  if (style.vertexUV) uv = fma(uv, boxes[instance].uv.zw, boxes[instance].uv.xy);
  return {clip, uv, instance, face};
}

float4 rollingLight(float2 uv, float2 phase, float3 left, float3 right) {
  const float2 pos = uv - .5f;
  const float radius = length(pos);
  const float threshold = 1.5f * phase.x;
  const float time = phase.y;
  const float mask = smoothstep(threshold - .1f, threshold, radius);
  const float2 xy = float2(10 * radius - 5 * time, 5 * atan2(pos.y, pos.x));
  const float4 cell = floor(xy).xyxy + float4(0, 0, 1, 1);
  const float4 seed = cell.xzxz * 12.9898f + cell.yyww * 78.233f;
  const float4 corners = fract(sin(seed) * 43758.5453f);
  const float2 u = smoothstep(0.f, 1.f, fract(xy));
  const float noise = mix(mix(corners.x, corners.y, u.x), mix(corners.z, corners.w, u.x), u.y);
  const float edge = 1 - smoothstep(0.f, .05f, abs(radius - threshold + noise * .1f));
  const float3 glow = float3(.6f, .8f, 1.f) * edge * sin(time * 20) * (1 - mask);
  return float4(mix(right, left, mask) + glow, 1);
}

fragment float4 boxColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                         texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]],
                         constant uint& pages [[buffer(1)]], constant DrawStyle& style [[buffer(2)]]) {
  Box box = boxes[in.instance];
  float2 uv;
  if (style.vertexUV) {
    uv = float2(in.uv.x, 1 - in.uv.y);
  } else if (style.gridUV) {
    float2 logical = fma(in.uv, box.uv.zw, box.uv.xy);
    uv = float2(logical.x, 1 - logical.y);
  } else {
    uv = fma(in.uv * float2(1, -1), box.uv.zw, float2(box.uv.x, 1 - box.uv.y));
  }
  float4 left = a.sample(linear, uv);
  float4 right = b.sample(linear, uv);
  if (style.blocks) return box.material.x == 0 ? left : float4(right.rgb * box.material.y, right.a);
  if (style.columns) return uv.y <= box.material.x ? right : left;
  if (style.rolling) return rollingLight(in.uv, box.material.xy, left.rgb, right.rgb);
  if (style.glint && box.material.x > 0) {
    float d = 1 - smoothstep(0.f, .1f, abs(box.material.y - uv.x));
    return right + d * d;
  }
  if (!pages) return mix(left, right, box.material.x);
  if (in.face == 4) return float4(left.rgb * box.material.x, left.a);
  if (in.face == in.instance) return right;
  return float4(0, 0, 0, 1);
}

float flashNoise(float2 point) {
  return fract(sin(dot(point, float2(12.9898f, 78.233f))) * 43758.5453f);
}

fragment float4 flashColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                           texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]]) {
  float2 uv = float2(in.uv.x, 1 - in.uv.y);
  if (in.instance == 0) return b.sample(linear, uv);
  float4 settings = boxes[in.instance].uv;
  float4 src = a.sample(linear, uv);
  float noise = flashNoise(in.uv * settings.y) * settings.z;
  float scratch = step(.998f, flashNoise(float2(in.uv.x * 20, settings.y * .1f)));
  float3 lit = src.rgb * settings.x + noise * .15f;
  return float4(mix(lit, lit + .3f, scratch * settings.w), src.a);
}

fragment float4 gridColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]],
                          constant uint& wipe [[buffer(1)]]) {
  Box box = boxes[in.instance];
  float3 p = box.uv.xyz;
  float2 tile;
  float d = box.uv.w;
  float last = wipe ? 1 : 2;
  switch (in.face) {
    case 0: tile = float2(last - p.z, p.y); break;
    case 1: tile = p.zy; break;
    case 2: tile = float2(p.x, last - p.z); break;
    case 3: tile = p.xz; break;
    case 4: tile = p.xy; break;
    default: tile = float2(last - p.x, p.y);
  }
  float2 logical = fma(in.uv, float2(d), tile * d);
  float2 uv = float2(logical.x, 1 - logical.y);
  float amount = box.material.x;
  if (wipe) {
    float edge = dot(in.uv, float2(.707f)) - 1.914f * amount;
    amount = smoothstep(-.5f, 0.f, edge);
  }
  float4 c = mix(a.sample(linear, uv), b.sample(linear, uv), amount);
  return float4(c.rgb * box.material.y, c.a);
}

struct CardSurface {
  float4 position [[position]];
  float2 uv;
};

vertex CardSurface glassVertex(uint index [[vertex_id]], constant Box& card [[buffer(0)]]) {
  constexpr uint corners[] = {0, 1, 3, 0, 3, 2};
  const uint c = corners[index];
  float2 uv = float2(c & 1, 1 - (c >> 1));
  float2 pt = (uv - .5f) * 10;
  float4 clip = fma(card.clip[0], pt.x, card.clip[3]) + card.clip[1] * pt.y;
  clip.z = (clip.z + clip.w) * .5f;
  return {clip, uv};
}

fragment float4 glassColor(CardSurface in [[stage_in]], texture2d<float> a [[texture(0)]],
                           texture2d<float> b [[texture(1)]], constant Box& card [[buffer(0)]]) {
  float amount = card.material.x;
  float2 uv = float2(in.uv.x, 1 - in.uv.y);
  float2 grid = in.uv * 100 + amount * 10;
  float noise = fract(sin(dot(grid, float2(12.9898f, 78.233f))) * 43758.5453f);
  float3 rgb;
  for (uint i = 0; i < 3; ++i) {
    float shift = card.material.y * .02f * (1.f - i);
    float2 q = uv + (uv - .5f) * shift;
    rgb[i] = mix(a.sample(linear, q)[i], b.sample(linear, q)[i], amount);
  }
  return float4(fma(float3(card.material.z * .3f), float3(noise), rgb), 1);
}

kernel void exposeGlass(texture2d<float, access::read> src [[texture(0)]],
                        texture2d<float, access::write> dst [[texture(1)]],
                        constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float4 c = src.read(xy);
  dst.write(float4(c.rgb * lens.w, c.a), xy);
}

kernel void separateColors(texture2d<float> src [[texture(0)]],
                           texture2d<float, access::write> dst [[texture(1)]],
                           constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float2 d = lens.xy * length(uv - .5f);
  float4 c = src.sample(linear, uv);
  if (c.a > 0) {
    c.r = src.sample(linear, uv + d).r;
    c.b = src.sample(linear, uv - d).b;
  }
  dst.write(c, xy);
}

struct BlurSettings {
  float redX, redY, radius, strength, highlight;
  uint taps;
  float prism;
};

kernel void softenHighlights(texture2d<float> src [[texture(0)]],
                             texture2d<float, access::write> dst [[texture(1)]],
                             constant BlurSettings& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float4 sum = 0, peak = 0;
  float total = 0;
  for (uint i = 0; i < lens.taps; ++i) {
    float t = float(i) / lens.taps;
    float angle = float(i) * 6.28318f / lens.taps;
    float2 delta = float2(cos(angle), sin(angle)) * sqrt(t) * (lens.radius / 512);
    float4 color = src.sample(linear, uv + delta);
    float luma = dot(color.rgb, float3(.299f, .587f, .114f));
    float weight = fma(pow(luma, 9.f), 539.45f, .4f);
    peak = max(peak, color);
    sum += color * weight;
    total += weight;
  }
  float4 mean = saturate(sum / total);
  dst.write(mix(src.sample(linear, uv), mix(mean, peak, mean * lens.highlight), lens.strength), xy);
}

kernel void dispersePanels(texture2d<float> src [[texture(0)]],
                           texture2d<float, access::write> dst [[texture(1)]],
                           constant BlurSettings& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  uv.y = 1 - uv.y;
  float m = lens.prism;
  float zoom = 2 * m * m;
  float start = max(.01f, 1.2f * m), end = max(.01f, .8f * m);
  float2 a = (uv - .5f) / mix(1.f, start, zoom) + .5f;
  float2 b = (uv - .5f) / mix(1.f, end, zoom) + .5f;
  float smooth = .4f * m;
  float hue = sqrt(.7f * m);
  int taps = int(mix(2.f, max(2.f, 80 * (start - end) * zoom), smooth * smooth));
  float4 neutral = 0, tint = 0, weights = 0;
  float total = 0;
  for (int i = 0; i <= taps; ++i) {
    float t = float(i) / taps;
    float2 pos = mix(a, b, t);
    float2 coord = abs(fract((pos + 1) * .5f) * 2 - 1);
    float4 c = src.sample(linear, coord);
    float weight = pow(max(.001f, 1 - t), 1 + 2 * (start - end));
    float3 band = saturate(1 - abs((1 - t) * 2 - float3(0, 1, 2)));
    float4 channels = float4(mix(float3(.01f), band, hue) * weight, 1);
    neutral += c * weight;
    total += weight;
    tint += c * channels;
    weights += channels;
  }
  dst.write(mix(neutral / total, tint / weights, hue), xy);
}

kernel void resolveBoxes(texture2d<float> src [[texture(0)]],
                         texture2d<float, access::write> dst [[texture(1)]],
                         uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  // Round UVs before the flip. Fusing it into the scale shifts half-texel ties.
  dst.write(src.sample(linear, float2(uv.x, 1 - saturate(uv.y))), xy);
}
)";

struct Pipelines : ae::Compute {
  id<MTLRenderPipelineState> boxes, glass, grid, flash, tumble;
  id<MTLDepthStencilState> depth;
  id<MTLComputePipelineState> split, blur, exposure, resolve, prism;

  Pipelines() : Compute(source) {
    if ([device supportsTextureSampleCount:4])
      tumble = raster(@"boxVertex", @"boxColor", nil, MTLPixelFormatDepth32Float, 4);
    boxes = raster(@"boxVertex", @"boxColor", nil, MTLPixelFormatDepth32Float);
    flash = raster(@"boxVertex", @"flashColor", nil, MTLPixelFormatDepth32Float);
    grid = raster(@"boxVertex", @"gridColor", nil, MTLPixelFormatDepth32Float);
    glass = raster(@"glassVertex", @"glassColor", nil, MTLPixelFormatDepth32Float);
    auto test = [MTLDepthStencilDescriptor new];
    test.depthCompareFunction = MTLCompareFunctionLess;
    test.depthWriteEnabled = YES;
    depth = [device newDepthStencilStateWithDescriptor:test];
    split = compile(@"separateColors");
    exposure = compile(@"exposeGlass");
    blur = compile(@"softenHighlights");
    resolve = compile(@"resolveBoxes");
    prism = compile(@"dispersePanels");
  }
};

bool filter(id<MTLCommandBuffer> command, id<MTLComputePipelineState> pipeline,
            id<MTLTexture> src, id<MTLTexture> dst, const BoxLens* lens = nullptr) {
  auto encoder = [command computeCommandEncoder];
  if (!encoder) return false;
  [encoder setComputePipelineState:pipeline];
  [encoder setTexture:src atIndex:0];
  [encoder setTexture:dst atIndex:1];
  if (lens) [encoder setBytes:lens length:sizeof(*lens) atIndex:0];
  ae::Compute::dispatch(encoder, dst.width, dst.height);
  return true;
}

}  // namespace

struct BoxRaster::Frames {
  id<MTLTexture> left, right, result, surface, depth, channels, msaa;

  bool prepare(id<MTLDevice> device, const Sampler& image, bool post, bool square, bool multisample) {
    const auto width = square ? Scene::extent : image.width;
    const auto height = square ? Scene::extent : image.height;
    if (!left || !right || !result || left.width != image.width || left.height != image.height ||
        result.width != width || result.height != height) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                 width:image.width height:image.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead;
      left = [device newTextureWithDescriptor:desc];
      right = [device newTextureWithDescriptor:desc];
      desc.usage = MTLTextureUsageShaderWrite;
      desc.width = width;
      desc.height = height;
      result = [device newTextureWithDescriptor:desc];
    }
    if (!surface || !depth || bool(msaa) != multisample || (post && !channels)) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                 width:Scene::extent height:Scene::extent mipmapped:NO];
      desc.storageMode = MTLStorageModePrivate;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      if (post) channels = [device newTextureWithDescriptor:desc];
      desc.usage |= MTLTextureUsageRenderTarget;
      surface = [device newTextureWithDescriptor:desc];
      desc.usage = MTLTextureUsageRenderTarget;
      msaa = nil;
      if (multisample) {
        desc.textureType = MTLTextureType2DMultisample;
        if (@available(macOS 11, *)) {
          if ([device supportsFamily:MTLGPUFamilyApple1]) desc.storageMode = MTLStorageModeMemoryless;
        }
        desc.sampleCount = 4;
        msaa = [device newTextureWithDescriptor:desc];
      }
      desc.pixelFormat = MTLPixelFormatDepth32Float;
      depth = [device newTextureWithDescriptor:desc];
    }
    return left && right && result && surface && depth && (!post || channels) &&
           (!multisample || msaa);
  }

  bool draw(id<MTLCommandBuffer> cmd, const Pipelines& gpu, std::span<const BoxInstance> boxes,
            Material material, id<MTLRenderPipelineState> pipeline) {
    const bool card = material == Material::Glass;
    const auto style = styleFor(material);
    const bool plane = material == Material::Planes || style.folded || material == Material::Tumble;
    const bool grid = material == Material::Collapse || material == Material::Voxel;
    const unsigned invertViewport = grid || style.gridUV || style.flash;
    const unsigned wipe = material == Material::Pages || material == Material::Voxel;
    const bool transparent = card || material == Material::Collapse || material == Material::ThinPanels ||
                             material == Material::Pivot || style.columns || style.glint ||
                             style.folded || style.blocks;
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = msaa ? msaa : surface;
    pass.colorAttachments[0].loadAction = MTLLoadActionClear;
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, transparent ? 0 : 1);
    pass.colorAttachments[0].storeAction = msaa ? MTLStoreActionMultisampleResolve : MTLStoreActionStore;
    if (msaa) pass.colorAttachments[0].resolveTexture = surface;
    pass.depthAttachment.texture = depth;
    pass.depthAttachment.loadAction = MTLLoadActionClear;
    pass.depthAttachment.storeAction = MTLStoreActionDontCare;
    pass.depthAttachment.clearDepth = 1;
    auto encoder = [cmd renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setRenderPipelineState:pipeline];
    if (card || invertViewport) {
      // Negating clip Y instead changes perspective interpolation on clipped triangles.
      constexpr double side = Scene::extent;
      [encoder setViewport:MTLViewport{0, side, side, -side, 0, 1}];
    }
    [encoder setDepthStencilState:gpu.depth];
    [encoder setCullMode:MTLCullModeNone];
    if (!card) {
      [encoder setVertexBytes:&invertViewport length:sizeof(invertViewport) atIndex:1];
      [encoder setFragmentBytes:&wipe length:sizeof(wipe) atIndex:1];
      [encoder setVertexBytes:&style length:sizeof(style) atIndex:2];
      if (!grid && !style.flash) [encoder setFragmentBytes:&style length:sizeof(style) atIndex:2];
    }
    [encoder setFragmentTexture:left atIndex:0];
    [encoder setFragmentTexture:right atIndex:1];
    // Split inline instance data at Metal's 4 KiB limit without clearing the shared depth target.
    constexpr std::size_t batch = 4096 / sizeof(BoxInstance);
    while (!boxes.empty()) {
      const auto part = boxes.first(std::min(boxes.size(), batch));
      [encoder setVertexBytes:part.data() length:part.size_bytes() atIndex:0];
      [encoder setFragmentBytes:part.data() length:part.size_bytes() atIndex:0];
      // The double-sided plane is face four. A second coplanar face can win rounded depth ties.
      [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:plane ? 24 : 0
                  vertexCount:(card || plane) ? 6 : 36
                instanceCount:part.size()];
      boxes = boxes.subspan(part.size());
    }
    [encoder endEncoding];
    return true;
  }
};

BoxRaster::BoxRaster() = default;
BoxRaster::~BoxRaster() = default;

bool BoxRaster::render(const Sampler& image, Pixels a, Pixels b, Output out,
                       std::span<const BoxInstance> boxes, Material mode, BoxLens lens) {
  if (mode == Material::Flash && boxes.size() != 2) return false;
  if (mode == Material::Glass && boxes.size() != 1) return false;
  static_assert(sizeof(BoxLens) == 28);
  if (lens.taps == 0 || lens.taps > 64 || !(lens.prism >= 0 && lens.prism <= 1)) return false;
  const bool batched = mode == Material::TileGrid || mode == Material::Columns;
  if (boxes.empty() || (!batched && boxes.size_bytes() > 4096)) return false;
  @autoreleasepool {
    static Pipelines gpu;
    const bool post = lens.redX || lens.redY || lens.strength;
    const bool card = mode == Material::Glass;
    auto finish = card ? gpu.exposure : gpu.blur;
    auto pipeline = card ? gpu.glass : gpu.boxes;
    if (mode == Material::Collapse || mode == Material::Voxel) pipeline = gpu.grid;
    if (mode == Material::Tumble) pipeline = gpu.tumble;
    if (mode == Material::Flash) pipeline = gpu.flash;
    if (!pipeline || !gpu.depth || !gpu.resolve ||
        (post && (!gpu.split || !finish)))
      return false;
    if (!frames_) frames_ = std::make_unique<Frames>();
    auto& f = *frames_;
    const bool square = mode == Material::ThinPanels;
    if (square && out.size() != Scene::extent * Scene::extent * 4) return false;
    if (!ae::supportsSharedTextures(gpu.device) ||
        !f.prepare(gpu.device, image, post, square, mode == Material::Tumble))
      return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto pitch = image.width * 4;
    [f.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:pitch];
    [f.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:pitch];
    auto cmd = [gpu.queue commandBuffer];
    if (!f.draw(cmd, gpu, boxes, mode, pipeline)) return false;
    if (post && (!filter(cmd, gpu.split, f.surface, f.channels, &lens) ||
                 !filter(cmd, finish, f.channels, f.surface, &lens)))
      return false;
    const bool disperse = square && lens.prism > 0;
    auto resolve = disperse ? gpu.prism : gpu.resolve;
    if (!resolve || !filter(cmd, resolve, f.surface, f.result, disperse ? &lens : nullptr) ||
        !ae::Compute::complete(cmd)) return false;
    [f.result getBytes:out.data() bytesPerRow:f.result.width * 4
            fromRegion:MTLRegionMake2D(0, 0, f.result.width, f.result.height) mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions::depth
