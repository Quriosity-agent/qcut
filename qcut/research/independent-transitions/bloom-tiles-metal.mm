#include "ae-keyframes.hpp"
#include "ae-metal.hpp"
#include "bloom-tiles.hpp"

namespace qcut::transitions {
namespace {
NSString* const source = @R"(
float spot(float2 position) {
  return fract(sin(dot(position, float2(12.9898f, 78.233f))) * 4.5453124f);
}

float3 mosaic(texture2d<float> src, float2 uv, float4 grid, float4 animation) {
  float2 tile = floor(uv * grid.xy);
  float2 pos = (tile / grid.xy) * (grid.xy - 2) / (grid.xy - 1) + 1 / grid.xy;
  float3 original = src.sample(linear, float2(pos.x, 1 - pos.y)).rgb;
  if (!animation.x) return original;
  float2 cell = floor(uv * grid.zy);
  float2 center = (cell + .5f) / grid.zy;
  float mask = 1;
  float seed = animation.y;
  for (int i = 0; i < int(animation.z); ++i) {
    float2 key = floor((seed + i) * float2(7, 3));
    float radius = .01f + .04f * spot(key + 2);
    float2 d = center - float2(spot(key), spot(key + 1));
    d.x *= grid.w;
    mask *= smoothstep(radius, radius + .01f, length(d));
  }
  float3 raw = src.sample(linear, float2(center.x, 1 - center.y)).rgb;
  float luma = dot(raw, float3(.3f, .59f, .11f));
  float x = 2 * spot(cell + seed * 7 + seed * luma) - 1;
  float3 tint = float3(max(x, 0.f), 1 - abs(x), max(-x, 0.f));
  return mix(original, tint, .4f * animation.x * (1 - mask));
}

kernel void tiles(texture2d<float> src [[texture(0)]], texture2d<float> original [[texture(1)]],
                  texture2d<float, access::write> dst [[texture(2)]],
                  constant float4& grid [[buffer(0)]], constant float4& animation [[buffer(1)]],
                  constant int& step [[buffer(2)]], uint2 xy [[thread_position_in_grid]]) {
  float2 size = float2(dst.get_width(), dst.get_height());
  if (any(xy >= uint2(size))) return;
  float2 uv = (float2(xy) + .5f) / size;
  float3 c;
  if (!step) {
    c = mosaic(src, float2(uv.x, 1 - uv.y), grid, animation);
  } else {
    float3 sum = src.read(xy).rgb;
    float total = 1;
    for (int i = 1; i <= 32; ++i) {
      float2 d = (step == 1 ? float2(i, 0) : float2(0, i)) / size;
      float weight = exp(-float(i * i) / 128.f);
      sum += weight * (src.sample(linear, uv + d).rgb + src.sample(linear, uv - d).rgb);
      total += 2 * weight;
    }
    c = sum / total;
    if (step == 2) c = original.read(xy).rgb + quantize(float4(c, 1)).rgb * animation.w;
  }
  dst.write(float4(c, 1), xy);
}
)";

struct TileDevice : ae::Compute {
  id<MTLComputePipelineState> apply;
  TileDevice() : Compute(source), apply(compile(@"tiles")) {}
};

enum class Step : int { Mosaic, Horizontal, Composite };

struct Controls {
  std::array<float, 4> grid, animation;
};

Controls controls(double progress, double width, double height) {
  constexpr ae::Easing start{1./6, 1./6, .66666667, 1};
  constexpr ae::Easing fall{.33333333, 0, 5./6, 5./6};
  constexpr ae::Easing rise{.174826657, 0, 5./6, 5./6};
  constexpr ae::Easing symmetric{1./6, 0, 5./6, 1};
  static const ae::Track<1> columns{
    {0, 9, {360}, {20}, start}, {9, 10, {20}, {15}, symmetric},
    {10, 16, {15}, {20}, rise}, {16, 24, {20}, {360}, {1./6, 1./6, .838773327, .871018661}},
  };
  static const ae::Track<1> rows{
    {0, 9, {540}, {100}, start}, {9, 10, {100}, {100}, symmetric},
    {10, 16, {100}, {120}, rise}, {16, 24, {120}, {960}, {1./6, 1./6, .838773327, .867947677}},
  };
  static const ae::Track<1> seeds{
    {0, 5, {360}, {20}, {1./6, 1./6, .26, 1}}, {5, 10, {20}, {9}, symmetric},
    {10, 16, {9}, {15}, {.537189106, 0, 5./6, 5./6}},
    {16, 24, {15}, {360}, {1./6, 1./6, .782176348, .82826657}},
  };
  static const ae::Track<1> noise{
    {3, 9, {0}, {1}, fall}, {9, 10, {1}, {1}, symmetric}, {10, 16, {1}, {0}, start},
  };
  static const ae::Track<1> bloom{
    {7, 10, {0}, {.5}, start}, {10, 13, {.5}, {0}, fall},
  };
  constexpr std::array<float, 20> spots{7, 7, 7, 11, 9, 9, 10, 12, 10, 12, 12, 10, 12, 10, 9, 9, 11, 7, 7, 7};
  // A float clock can put a spot and its seed on opposite sides of a keyframe.
  const double frame = std::round(progress * 1'000'000) / 1'000'000 * 25;
  auto value = [&](const ae::Track<1>& track, double scale = 1.) {
    return float(track.at(frame).value()[0] * scale);
  };
  return {{value(columns, width / 1080), value(rows, height / 1920),
           value(seeds, width / 1080), float(width / height)},
          {value(noise), float(.3 * std::floor(frame * 10)),
           frame >= spots.size() ? 0.f : spots[std::size_t(frame)], value(bloom)}};
}
}  // namespace

struct BloomTiles::Frames {
  id<MTLTexture> source, mosaic, horizontal;

  Frames(id<MTLDevice> device, const Sampler& image) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    source = [device newTextureWithDescriptor:desc];
    mosaic = [device newTextureWithDescriptor:desc];
    horizontal = [device newTextureWithDescriptor:desc];
    if (!source || !mosaic || !horizontal) throw std::runtime_error("Cannot allocate bloom textures");
  }
};

BloomTiles::BloomTiles(std::size_t width, std::size_t height) : image_(width, height) {}
BloomTiles::~BloomTiles() = default;

void BloomTiles::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const TileDevice gpu;
    if (!gpu.apply) throw std::runtime_error("Tile bloom needs Metal");
    if (!frames_) frames_ = std::make_unique<Frames>(gpu.device, image_);
    auto& f = *frames_;
    const auto width = image_.width, height = image_.height;
    const auto region = MTLRegionMake2D(0, 0, width, height);
    const auto input = progress < .4 ? a : b;
    const auto params = controls(progress, width, height);
    [f.source replaceRegion:region mipmapLevel:0 withBytes:input.data() bytesPerRow:width * 4];
    auto cmd = [gpu.queue commandBuffer];
    auto run = [&](Step step, id<MTLTexture> src, id<MTLTexture> dst) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Missing tile encoder");
      [enc setComputePipelineState:gpu.apply];
      [enc setTexture:src atIndex:0];
      [enc setTexture:step == Step::Composite ? f.mosaic : src atIndex:1];
      [enc setTexture:dst atIndex:2];
      [enc setBytes:params.grid.data() length:sizeof(params.grid) atIndex:0];
      [enc setBytes:params.animation.data() length:sizeof(params.animation) atIndex:1];
      [enc setBytes:&step length:sizeof(step) atIndex:2];
      ae::Compute::dispatch(enc, width, height);
    };
    run(Step::Mosaic, f.source, f.mosaic);
    const bool glowing = params.animation[3] > 0;
    if (glowing) {
      run(Step::Horizontal, f.mosaic, f.horizontal);
      run(Step::Composite, f.horizontal, f.source);
    }
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Tile bloom render failed");
    auto final = glowing ? f.source : f.mosaic;
    [final getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
  }
}
}  // namespace qcut::transitions
