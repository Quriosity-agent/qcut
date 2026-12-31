#include "projected-tween.hpp"
#include "ae-metal.hpp"
#include <mutex>
#include "projected-materials.hpp"
#include "projected-blur-kernels.hpp"
#include "focus-materials.hpp"
#include "light-materials.hpp"
#include "distortion-materials.hpp"
#include "overlay-materials.hpp"
#include "fiber-materials.hpp"
#include "projected-effect.hpp"
#include "emitter-kernels.hpp"
#include "particle-life.hpp"
#include "particle-scenes.hpp"
#include "fragment-scenes.hpp"
#include "lens-materials.hpp"
#include "surface-materials.hpp"
#include "noise-materials.hpp"
#include "tween-materials.hpp"
#include "square-materials.hpp"
#include "flash-materials.hpp"
#include "glitch-kernels.hpp"
#include "reveal-kernels.hpp"

namespace qcut::transitions {
namespace {

using projected::Material;
using projected::Mesh;
using projected::Stage;
using projected::presets;

const Material* lookup(std::string_view id) {
  for (const auto& preset : presets) {
    if (preset.id == id) return &preset;
  }
  return nullptr;
}

NSString* const kernels = @R"(
struct Stage {
  uint backdrop, mesh, envelope;
  float clock, scale, gain, phase;
  uint useAspect;
};

struct Field {
  float2 uv;
  float t;
  float4 a, b;
};

float4 lookup(texture2d<float> clip, float2 pos) {
  return clip.sample(linear, float2(pos.x, 1 - pos.y));
}

float grain(float2 pos) {
  float2 n = fract(pos * float2(123.34f, 345.45f));
  n += dot(n, n + 34.345f);
  return fract(n.x * n.y);
}

float lattice(float2 point, bool fog) {
  if (!fog) return grain(point);
  float3 a = fract(point.xyx * .1031f);
  a += dot(a, a.yzx + 33.33f);
  return fract((a.x + a.y) * a.z);
}

float valueNoise(float2 p, bool fog) {
  float2 at = floor(p), w = smoothstep(float2(0), float2(1), fract(p));
  float lower = mix(lattice(at, fog), lattice(at + float2(1, 0), fog), w.x);
  float upper = mix(lattice(at + float2(0, 1), fog), lattice(at + 1, fog), w.x);
  return mix(lower, upper, w.y);
}
)";

NSString* const dispatcher = @R"(
struct Vertex {
  float4 position [[position]];
  float2 uv;
};

vertex Vertex plane(uint index [[vertex_id]], constant Stage& stage [[buffer(0)]]) {
  // The 53.1° camera sees a ten-unit plane tessellated into 100 strips. Changing
  // the diagonal or reducing UV precision changes the per-fragment random seeds.
  const uint2 corners[] = {{0, 1}, {1, 1}, {1, 0}, {0, 1}, {1, 0}, {0, 0}};
  uint2 at = corners[index % 6] + uint2(index / 6, 0);
  if (stage.mesh == 2) {
    const uint2 opposite[] = {{0, 1}, {0, 0}, {1, 1}, {0, 0}, {1, 0}, {1, 1}};
    float2 uv = float2(opposite[index]);
    float2 position = float2(uv.x - .5f, .5f - uv.y);
    return {float4(position * 20.0131435f, 5, 10), uv};
  }
  if (stage.mesh == 1) {
    float2 position = (float2(at) - .5f) * float2(10, -10);
    return {float4(position * 2.0013144f, 5, 10), float2(at)};
  }
  float2 uv = float2(precise::divide(float(at.x), 100.f), at.y);
  float2 position = float2(precise::divide(float(at.x) - 50, 10.f), 5 - 10.f * at.y);
  return {float4(position * 2.0013144f, 5, 10), uv};
}

fragment float4 draw(Vertex varying [[stage_in]], texture2d<float> a [[texture(0)]],
                    texture2d<float> b [[texture(1)]], constant Stage& stage [[buffer(0)]]) {
  float2 uv = varying.uv;
  float t = stage.clock;
  // Keep .8f literal. Subtracting .9f and .1f changes the pulse noise phase.
  Field f{uv, saturate((t - .1f) / .8f), lookup(a, uv), lookup(b, uv)};
  if (stage.envelope == 1) f.t = saturate((t - .05f) / .9f);
  if (stage.envelope == 2) f.t = t;
  float4 c = project(f, a, b, stage);
  if (stage.envelope != 2) {
    float fade = stage.envelope == 1 ? .05f : .1f;
    c = mix(f.a, c, smoothstep(0.f, fade, t));
    c = mix(c, f.b, smoothstep(1 - fade, 1.f, t));
  }
  if (stage.backdrop == 3) return c;
  if (stage.backdrop == 2) return float4(c.rgb, 1);
  float4 color = saturate(c) * saturate(c.a);
  if (stage.backdrop == 1) color.a += 1 - saturate(c.a);
  return color;
}

kernel void resizeFrame(texture2d<float> frame [[texture(0)]],
                        texture2d<float, access::write> out [[texture(1)]],
                        uint2 xy [[thread_position_in_grid]]) {
  uint2 extent(out.get_width(), out.get_height());
  if (any(xy >= extent)) return;
  float2 uv = (float2(xy) + .5f) / float2(extent);
  out.write(lookup(frame, uv), xy);
}
)";

// Dispatch only built-in entry points. A CLI identifier is never shader source.
NSString* librarySource() {
  auto select = [NSMutableString stringWithString:@R"(
constant uint materialIndex [[function_constant(0)]];
float4 project(Field f, texture2d<float> a, texture2d<float> b, constant Stage& stage) {
  switch (materialIndex) {
)"];
  unsigned i = 0;
  for (const auto& preset : presets) {
    [select appendFormat:@"case %u: return %s;\n", i++, preset.kernel];
  }
  [select appendString:@"default: return f.a; } }"];
  return [@[kernels, projected::particleLife, projected::emitter, projected::particleScenes,
            projected::fragmentScenes, projected::glitch, projected::reveal, projected::blur,
            projected::focusMaterials, projected::lightMaterials, projected::distortionMaterials,
            projected::overlayMaterials, projected::fiberMaterials, projected::lensMaterials,
            projected::surfaceMaterials, projected::noiseMaterials, projected::tweenMaterials,
            projected::squareMaterials,
            projected::flashMaterials,
            select, dispatcher]
          componentsJoinedByString:@"\n"];
}

struct Pipelines : ae::Compute {
  struct Entry {
    std::once_flag once;
    id<MTLRenderPipelineState> state = nil;
  };

  id<MTLComputePipelineState> resize;
  Entry draws[std::size(presets)];
  Pipelines() : Compute(librarySource()), resize(compile(@"resizeFrame")) {}

  // Specialize the fragment once per material. A runtime switch forces all
  // kernels to share register pressure and can change noise rounding.
  id<MTLRenderPipelineState> draw(unsigned index) {
    auto& entry = draws[index];
    std::call_once(entry.once, [&] {
      auto values = [MTLFunctionConstantValues new];
      [values setConstantValue:&index type:MTLDataTypeUInt atIndex:0];
      entry.state = raster(@"plane", @"draw", values);
    });
    return entry.state;
  }
};

}  // namespace

struct ProjectedEffect::Frames {
  unsigned preset;
  camera::TweenClock clock;
  id<MTLTexture> left, right, surface, result;
  bool prepare(id<MTLDevice> device, const Sampler& image) {
    if (left && right && surface && result) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageShaderWrite;
    result = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    desc.width = 1024;
    desc.height = 1024;
    surface = [device newTextureWithDescriptor:desc];
    return left && right && surface && result;
  }
};

bool ProjectedEffect::supports(std::string_view id) {
  return lookup(id) != nullptr;
}

ProjectedEffect::ProjectedEffect(std::size_t width, std::size_t height, std::string_view id)
    : image_(width, height), frames_(std::make_unique<Frames>()) {
  const auto* preset = lookup(id);
  if (!preset) throw std::invalid_argument("Unsupported projection preset");
  frames_->preset = preset - presets;
}

ProjectedEffect::~ProjectedEffect() = default;

ProjectedEffect::ProjectedEffect(std::size_t w, std::size_t h, std::string_view id,
                                 std::string_view schedule) : ProjectedEffect(w, h, id) {
  const auto count = projected::trackCount(presets[frames_->preset].id);
  if (!count) throw std::invalid_argument("Unsupported projected tween clock");
  frames_->clock = camera::TweenClock::parse(schedule, count);
}

void ProjectedEffect::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static Pipelines gpu;
    auto& f = *frames_;
    auto pipeline = gpu.draw(f.preset);
    if (!pipeline || !gpu.resize || !f.prepare(gpu.device, image_))
      throw std::runtime_error("Projected rendering needs Metal");
    const auto area = MTLRegionMake2D(0, 0, image_.width, image_.height);
    const auto pitch = image_.width * 4;
    [f.left replaceRegion:area mipmapLevel:0 withBytes:a.data() bytesPerRow:pitch];
    [f.right replaceRegion:area mipmapLevel:0 withBytes:b.data() bytesPerRow:pitch];
    const Stage stage = projected::sampleStage(presets[f.preset], progress, f.clock);
    auto cmd = [gpu.queue commandBuffer];
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = f.surface;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto draw = [cmd renderCommandEncoderWithDescriptor:pass];
    if (!draw) throw std::runtime_error("Missing projection encoder");
    [draw setRenderPipelineState:pipeline];
    [draw setVertexBytes:&stage length:sizeof(stage) atIndex:0];
    [draw setFragmentBytes:&stage length:sizeof(stage) atIndex:0];
    [draw setFragmentTexture:f.left atIndex:0];
    [draw setFragmentTexture:f.right atIndex:1];
    const unsigned vertexCount = stage.mesh == Mesh::Strips ? 600 : 6;
    [draw drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:vertexCount];
    [draw endEncoding];
    auto resize = [cmd computeCommandEncoder];
    if (!resize) throw std::runtime_error("Missing projection resize encoder");
    [resize setComputePipelineState:gpu.resize];
    [resize setTexture:f.surface atIndex:0];
    [resize setTexture:f.result atIndex:1];
    ae::Compute::dispatch(resize, image_.width, image_.height);
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Projection render failed");
    [f.result getBytes:out.data() bytesPerRow:pitch fromRegion:area mipmapLevel:0];
  }
}

}  // namespace qcut::transitions
