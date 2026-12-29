#include "box-raster.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::depth {
namespace {

NSString* const source = @R"(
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
                         constant Box* boxes [[buffer(0)]]) {
  // Keep the face diagonals stable. Depth ties on a shared edge go to the first triangle.
  constexpr uint corner[] = {0, 2, 1, 2, 3, 1};
  uint c = corner[index % 6], face = index / 6;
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
  float4 clip = boxes[instance].clip * float4(p, 1);
  clip.y = -clip.y;
  clip.z = (clip.z + clip.w) * .5f;
  return {clip, tex + .5f, instance, face};
}

fragment float4 boxColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                         texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]],
                         constant uint& pages [[buffer(1)]]) {
  Box box = boxes[in.instance];
  float2 uv = fma(in.uv * float2(1, -1), box.uv.zw, float2(box.uv.x, 1 - box.uv.y));
  float4 left = a.sample(linear, uv);
  float4 right = b.sample(linear, uv);
  if (!pages) return mix(left, right, box.material.x);
  if (in.face == 4) return float4(left.rgb * box.material.x, left.a);
  if (in.face == in.instance) return right;
  return float4(0, 0, 0, 1);
}

kernel void separateColors(texture2d<float> src [[texture(0)]],
                           texture2d<float, access::write> dst [[texture(1)]],
                           constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float2 d = lens.xy * length(uv - .5f);
  float4 c = src.sample(linear, uv);
  c.r = src.sample(linear, uv + d).r;
  c.b = src.sample(linear, uv - d).b;
  dst.write(c, xy);
}

kernel void softenHighlights(texture2d<float> src [[texture(0)]],
                             texture2d<float, access::write> dst [[texture(1)]],
                             constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float4 sum = 0, peak = 0;
  float total = 0;
  for (uint i = 0; i < 10; ++i) {
    float t = float(i) / 10;
    float angle = float(i) * 6.28318f / 10;
    float2 delta = float2(cos(angle), sin(angle)) * sqrt(t) * (lens.z / 512);
    float4 color = src.sample(linear, uv + delta);
    float luma = dot(color.rgb, float3(.299f, .587f, .114f));
    float weight = fma(pow(luma, 9.f), 539.45f, .4f);
    peak = max(peak, color);
    sum += color * weight;
    total += weight;
  }
  float4 mean = saturate(sum / total);
  dst.write(mix(src.sample(linear, uv), mix(mean, peak, mean), lens.w), xy);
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
  id<MTLRenderPipelineState> boxes;
  id<MTLDepthStencilState> depth;
  id<MTLComputePipelineState> split, blur, resolve;

  Pipelines() : Compute(source) {
    boxes = raster(@"boxVertex", @"boxColor", nil, MTLPixelFormatDepth32Float);
    auto test = [MTLDepthStencilDescriptor new];
    test.depthCompareFunction = MTLCompareFunctionLess;
    test.depthWriteEnabled = YES;
    depth = [device newDepthStencilStateWithDescriptor:test];
    split = compile(@"separateColors");
    blur = compile(@"softenHighlights");
    resolve = compile(@"resolveBoxes");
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
  id<MTLTexture> left, right, result, surface, depth, channels;

  bool prepare(id<MTLDevice> device, const Sampler& image, bool post) {
    if (!left || !right || !result || left.width != image.width || left.height != image.height) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                 width:image.width height:image.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead;
      left = [device newTextureWithDescriptor:desc];
      right = [device newTextureWithDescriptor:desc];
      desc.usage = MTLTextureUsageShaderWrite;
      result = [device newTextureWithDescriptor:desc];
    }
    if (!surface || !depth || (post && !channels)) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                 width:Scene::extent height:Scene::extent mipmapped:NO];
      desc.storageMode = MTLStorageModePrivate;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      if (post) channels = [device newTextureWithDescriptor:desc];
      desc.usage |= MTLTextureUsageRenderTarget;
      surface = [device newTextureWithDescriptor:desc];
      desc.pixelFormat = MTLPixelFormatDepth32Float;
      desc.usage = MTLTextureUsageRenderTarget;
      depth = [device newTextureWithDescriptor:desc];
    }
    return left && right && result && surface && depth && (!post || channels);
  }

  bool draw(id<MTLCommandBuffer> cmd, const Pipelines& gpu, std::span<const BoxInstance> boxes,
            Material material) {
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = surface;
    pass.colorAttachments[0].loadAction = MTLLoadActionClear;
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 1);
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    pass.depthAttachment.texture = depth;
    pass.depthAttachment.loadAction = MTLLoadActionClear;
    pass.depthAttachment.storeAction = MTLStoreActionDontCare;
    pass.depthAttachment.clearDepth = 1;
    auto encoder = [cmd renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setRenderPipelineState:gpu.boxes];
    [encoder setDepthStencilState:gpu.depth];
    [encoder setCullMode:MTLCullModeNone];
    [encoder setVertexBytes:boxes.data() length:boxes.size_bytes() atIndex:0];
    [encoder setFragmentBytes:boxes.data() length:boxes.size_bytes() atIndex:0];
    [encoder setFragmentBytes:&material length:sizeof(material) atIndex:1];
    [encoder setFragmentTexture:left atIndex:0];
    [encoder setFragmentTexture:right atIndex:1];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:36
              instanceCount:boxes.size()];
    [encoder endEncoding];
    return true;
  }
};

BoxRaster::BoxRaster() = default;
BoxRaster::~BoxRaster() = default;

bool BoxRaster::render(const Sampler& image, Pixels a, Pixels b, Output out,
                       std::span<const BoxInstance> boxes, Material mode, BoxLens lens) {
  if (boxes.empty() || boxes.size_bytes() > 4096) return false;
  @autoreleasepool {
    static Pipelines gpu;
    const bool post = lens.redX || lens.redY || lens.strength;
    if (!gpu.boxes || !gpu.depth || !gpu.resolve || (post && (!gpu.split || !gpu.blur)))
      return false;
    if (!frames_) frames_ = std::make_unique<Frames>();
    auto& f = *frames_;
    if (!ae::supportsSharedTextures(gpu.device) || !f.prepare(gpu.device, image, post)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto pitch = image.width * 4;
    [f.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:pitch];
    [f.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:pitch];
    auto cmd = [gpu.queue commandBuffer];
    if (!f.draw(cmd, gpu, boxes, mode)) return false;
    if (post && (!filter(cmd, gpu.split, f.surface, f.channels, &lens) ||
                 !filter(cmd, gpu.blur, f.channels, f.surface, &lens)))
      return false;
    if (!filter(cmd, gpu.resolve, f.surface, f.result) || !ae::Compute::complete(cmd)) return false;
    [f.result getBytes:out.data() bytesPerRow:pitch fromRegion:region mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions::depth
