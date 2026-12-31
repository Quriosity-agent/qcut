#include "box-raster.hpp"
#include "ae-metal.hpp"
#include "box-materials.hpp"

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
    case Saw: return {.gridUV = 1};
    case Mosaic: return {.vertexUV = 1, .gridUV = 1};
    case Pivot: return {.x = 10, .y = 10, .z = 10, .gridUV = 1};
    case Planes: return {.vertexUV = 1};
    case Rolling: return {.gridUV = 1, .rolling = 1};
    case ThinPanels: return {10, 10, .001f};
    case TileGrid: return {.gridUV = 1};
    case Tumble: return {.z = 0, .gridUV = 1};
    default: return {};
  }
}

struct Pipelines : ae::Compute {
  id<MTLRenderPipelineState> boxes, glass, grid, flash, tumble, mosaic, saw;
  id<MTLDepthStencilState> depth;
  id<MTLComputePipelineState> split, blur, exposure, resolve, prism, cover;

  Pipelines() : Compute(boxMaterials) {
    cover = compile(@"coverSaw");
    saw = raster(@"sawVertex", @"sawColor", nil, MTLPixelFormatDepth32Float, 1,
                 ae::MetalBlend::Straight);
    mosaic = raster(@"boxVertex", @"mosaicColor", nil, MTLPixelFormatDepth32Float, 1,
                    ae::MetalBlend::Premultiplied);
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
  if ((mode == Material::Glass || mode == Material::Saw) && boxes.size() != 1) return false;
  static_assert(sizeof(BoxLens) == 28);
  if (lens.taps == 0 || lens.taps > 64 || !(lens.prism >= 0 && lens.prism <= 1)) return false;
  const bool batched = mode == Material::TileGrid || mode == Material::Columns ||
                       mode == Material::Mosaic;
  if (boxes.empty() || (!batched && boxes.size_bytes() > 4096)) return false;
  @autoreleasepool {
    static Pipelines gpu;
    const bool post = lens.redX || lens.redY || lens.strength;
    const bool card = mode == Material::Glass;
    auto finish = card ? gpu.exposure : gpu.blur;
    auto pipeline = card ? gpu.glass : gpu.boxes;
    if (mode == Material::Collapse || mode == Material::Voxel) pipeline = gpu.grid;
    const bool saw = mode == Material::Saw;
    if (saw) pipeline = gpu.saw;
    if (mode == Material::Mosaic) pipeline = gpu.mosaic;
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
        !f.prepare(gpu.device, image, post || saw, square, mode == Material::Tumble))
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
    // The composited layer applies its stored alpha before the final bilinear resize.
    if (saw && (!gpu.cover || !filter(cmd, gpu.cover, f.surface, f.channels))) return false;
    const auto source = saw ? f.channels : f.surface;
    if (!resolve || !filter(cmd, resolve, source, f.result, disperse ? &lens : nullptr) ||
        !ae::Compute::complete(cmd)) return false;
    [f.result getBytes:out.data() bytesPerRow:f.result.width * 4
            fromRegion:MTLRegionMake2D(0, 0, f.result.width, f.result.height) mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions::depth
