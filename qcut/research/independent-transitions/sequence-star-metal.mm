#include "sequence-star.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions {
namespace {
NSString* const kernels = @R"(
kernel void soften(texture2d<float> source [[texture(0)]],
                   texture2d<float,access::write> target [[texture(1)]],
                   constant float2& stepUV [[buffer(0)]],
                   uint2 pixel [[thread_position_in_grid]]) {
  uint2 size(target.get_width(),target.get_height());
  if(any(pixel>=size)) return;
  float2 uv=(float2(pixel)+.5f)/float2(size);
  constexpr float weights[]={19,17,15,13,11,8,5,2};
  float4 total=source.sample(linear,uv)*20;
  for(uint i=0;i<8;++i){
    float2 delta=stepUV*float(i+1);
    total+=(source.sample(linear,uv+delta)+source.sample(linear,uv-delta))*weights[i];
  }
  target.write(total/200.f,pixel);
}

kernel void scatter(texture2d<float> source [[texture(0)]],
                    texture2d<float,access::write> target [[texture(1)]],
                    constant float2* offsets [[buffer(0)]], constant uint& count [[buffer(1)]],
                    uint2 pixel [[thread_position_in_grid]]){
  uint2 size(target.get_width(),target.get_height());
  if(any(pixel>=size)) return;
  float2 uv=(float2(pixel)+.5f)/float2(size);
  float2 unit=1.f/float2(source.get_width(),source.get_height());
  float3 sum=0,weights=0;
  for(uint i=0;i<count;++i){
    float3 sampleColor=source.sample(linear,uv+unit*offsets[i]).rgb;
    float3 square=sampleColor*sampleColor;
    float3 fourth=square*square;
    float3 weight=.4f+539.35f*fourth*fourth*sampleColor;
    sum+=weight*sampleColor;
    weights+=weight;
  }
  target.write(float4(sum/weights,source.sample(linear,uv).a),pixel);
}
)";

struct StarGPU : ae::Compute {
  id<MTLComputePipelineState> soften, scatter;
  StarGPU() : Compute(kernels), soften(compile(@"soften")), scatter(compile(@"scatter")) {}
};
}  // namespace

struct SequenceStar::Textures {
  id<MTLTexture> mix, horizontal, vertical;
  Textures(id<MTLDevice> device, const Sampler& full, const Sampler& work) {
    auto create = [&](const Sampler& size) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                     width:size.width
                                                                    height:size.height
                                                                 mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      return [device newTextureWithDescriptor:desc];
    };
    mix = create(work);
    horizontal = create(full);
    vertical = create(full);
    if (!mix || !horizontal || !vertical)
      throw std::runtime_error("Cannot allocate star blur textures");
  }
};

bool SequenceStar::blurMetal(const Sampler& image, const Sampler& work, float dx, float dy,
                             const Aperture& offsets, bool reverse) {
  @autoreleasepool {
    static const StarGPU gpu;
    if (!gpu.soften || !gpu.scatter) return false;
    if (textures_.use_count() != 1 || textures_->mix.width != work.width ||
        textures_->mix.height != work.height || textures_->horizontal.width != image.width ||
        textures_->horizontal.height != image.height)
      textures_ = std::make_shared<Textures>(gpu.device, image, work);
    auto& tex = *textures_;
    const auto region = MTLRegionMake2D(0, 0, work.width, work.height);
    auto source = reverse ? tex.horizontal : tex.mix;
    [source replaceRegion:MTLRegionMake2D(0, 0, source.width, source.height)
              mipmapLevel:0
                withBytes:mix_.data()
              bytesPerRow:source.width * 4];
    auto cmd = [gpu.queue commandBuffer];
    auto pass = [&](id<MTLComputePipelineState> kernel, id<MTLTexture> src, id<MTLTexture> dst,
                    Point params) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Cannot encode star blur pass");
      [enc setComputePipelineState:kernel];
      [enc setTexture:src atIndex:0];
      [enc setTexture:dst atIndex:1];
      if (kernel == gpu.scatter) {
        const unsigned count = offsets.size();
        [enc setBytes:offsets.data() length:offsets.size() * sizeof(Point) atIndex:0];
        [enc setBytes:&count length:sizeof(count) atIndex:1];
      } else
        [enc setBytes:&params length:sizeof(params) atIndex:0];
      ae::Compute::dispatch(enc, dst.width, dst.height);
    };
    if (reverse) {
      pass(gpu.scatter, tex.horizontal, tex.mix, Point{});
      pass(gpu.soften, tex.mix, tex.vertical, Point{dx, 0});
      pass(gpu.soften, tex.vertical, tex.mix, Point{0, dy});
    } else {
      pass(gpu.soften, tex.mix, tex.horizontal, Point{dx, 0});
      pass(gpu.soften, tex.horizontal, tex.vertical, Point{0, dy});
      pass(gpu.scatter, tex.vertical, tex.mix, Point{});
    }
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Star blur failed");
    [tex.mix getBytes:mix_.data() bytesPerRow:work.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions
