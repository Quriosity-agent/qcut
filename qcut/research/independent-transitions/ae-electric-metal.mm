#include "ae-electric.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions {
namespace {
NSString* const source = @R"(
// Keep the two rotations and the octave offset as uniforms, even at zero.
// Folding these transforms changes the packed field before the highlight cutoff.
struct Wave {
  float width, height, pitch, evolution, frequency, decay, angle, rotate, sx, sy, complexity;
};
struct Corner { float4 position [[position]]; float2 uv; };

vertex Corner noiseQuad(uint index [[vertex_id]]) {
  float2 uv = float2(index & 1, 1 - (index >> 1));
  return {float4(uv * float2(2, -2) + float2(-1, 1), 0, 1), uv};
}

float2 scatter(float2 point, float pitch, float bias) {
  float2 unit = fract(point * pitch);
  return unit + dot(unit, unit.yx + bias);
}

float2 direction(float2 cell, float seed, float evolution) {
  float2 phase = scatter(cell, 1324.518f, 22.541f);
  float start = fract((phase.x + phase.y) * phase.y);
  float2 t = start + evolution * float2(.25, 2);
  float2 ticks = floor(t);
  float2 values[2];
  for (int step = 0; step < 2; ++step) {
    float2 freq = 34.532f + (ticks + step) * 2 + seed * .8031f;
    float2 a = scatter(cell, freq.x, 15.434f);
    float2 b = scatter(cell, freq.y, 15.434f);
    float2 sum = float2(a.x + a.y, b.x + b.y) + .523f;
    values[step] = fract(sum * float2(a.x, b.y) + start);
  }
  float2 v = mix(values[0], values[1] + float2(1, 0), fract(t));
  float theta = 6.28318f * v.x;
  return float2(cos(theta), sin(theta)) * (.75f + .25f * v.y);
}

float lattice(float2 p, float seed, float evolution) {
  float2 cell = floor(p), d = fract(p);
  float2 blend = smoothstep(0.f, 1.f, d);
  float2 row;
  for (int y = 0; y <= 1; ++y) {
    float2 left = float2(0, y), right = float2(1, y);
    float a = dot(direction(cell + left, seed, evolution), d - left);
    float b = dot(direction(cell + right, seed, evolution), d - right);
    row[y] = mix(a, b, blend.x);
  }
  return .5f + .5f * mix(row.x, row.y, blend.y);
}

float2 latticePair(float2 uv, float evolution) {
  return float2(lattice(uv, 3.11f, evolution), lattice(uv, 10.71f, evolution));
}

fragment float4 electricField(Corner v [[stage_in]], constant Wave& w [[buffer(0)]]) {
  float2 extent = float2(w.width, w.height);
  float2 scale = extent * 720 / min(w.width, w.height);
  float2 initial = v.uv;
  initial.y *= w.height / w.width;
  float u = cos(w.rotate), t = sin(w.rotate);
  initial = float2x2(u, t, -t, u) * (initial - .5f) + .5f;
  initial.y *= w.width / w.height;
  float2 p = initial / w.pitch - 10;
  // The first octave uses the untransformed lattice.
  float2 result = latticePair(p * scale * .01f, w.evolution);
  float norm = 1, gain = w.decay;
  float c = cos(w.angle), s = sin(w.angle);
  float2x2 rotation = float2x2(c, s, -s, c);
  for (uint i = 1; i < w.complexity; ++i) {
    p -= float2(w.sx, w.sy) / scale;
    p.y *= w.height / w.width;
    p = rotation * (p - .5f) + .5f;
    p.y *= w.width / w.height;
    p *= 100.f / w.frequency;
    float2 uv = p * scale * .01f;
    result += gain * latticePair(uv, w.evolution);
    norm += gain;
    gain *= w.decay;
  }
  float2 encoded = saturate(result / norm) * 255;
  return float4(floor(encoded.x) / 255, fract(encoded.x), floor(encoded.y) / 255, fract(encoded.y));
}

kernel void displace(texture2d<float> src [[texture(0)]],
                     texture2d<float> field [[texture(1)]],
                     texture2d<float, access::write> dst [[texture(2)]],
                     uint2 pos [[thread_position_in_grid]]) {
  const uint2 size(src.get_width(), src.get_height());
  if (any(pos >= size)) return;
  const float2 uv = (float2(pos) + .5f) / float2(size);
  // Field rasterization uses an upward V axis. Frame buffers are top-down.
  const float4 packed = field.sample(linear, float2(uv.x, 1 - uv.y));
  const float2 value = packed.xz + packed.yw / 255.f;
  const float2 offset = (value - .5f) * (.08f * 3.f * .4f * min(size.x, size.y)) / float2(size);
  const float2 p = uv + offset * float2(1, -1);
  dst.write(all(p >= 0) && all(p <= 1) ? src.sample(linear, p) : float4(0), pos);
}
)";

struct ElectricGPU : ae::Compute {
  id<MTLComputePipelineState> displace;
  id<MTLRenderPipelineState> noise;
  ElectricGPU()
      : Compute(source), displace(compile(@"displace")),
        noise(raster(@"noiseQuad", @"electricField")) {}
};
}  // namespace

struct ElectricCurrent::Textures {
  id<MTLTexture> input, field, output;

  Textures(id<MTLDevice> device, const Sampler& image, const Sampler& plane) {
    auto allocate = [&](const Sampler& shape) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                    width:shape.width height:shape.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite | MTLTextureUsageRenderTarget;
      return [device newTextureWithDescriptor:desc];
    };
    input = allocate(image);
    field = allocate(plane);
    output = allocate(image);
    if (!input || !field || !output)
      throw std::runtime_error("Cannot allocate electric current textures");
  }
};

bool ElectricCurrent::displace(Pixels input, float evolution) {
  @autoreleasepool {
    static const ElectricGPU gpu;
    if (!gpu.displace || !gpu.noise) return false;
    const Sampler plane(std::max(1.f, image_.width * .25f), std::max(1.f, image_.height * .25f));
    if (textures_.use_count() != 1)
      textures_ = std::make_shared<Textures>(gpu.device, image_, plane);
    auto& f = *textures_;
    const auto region = MTLRegionMake2D(0, 0, image_.width, image_.height);
    [f.input replaceRegion:region mipmapLevel:0 withBytes:input.data() bytesPerRow:image_.width * 4];
    auto cmd = [gpu.queue commandBuffer];
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = f.field;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto draw = [cmd renderCommandEncoderWithDescriptor:pass];
    [draw setRenderPipelineState:gpu.noise];
    const float field[] = {float(plane.width), float(plane.height), .4f, evolution,
                           56, .6f, 0, 0, 0, 0, 10};
    [draw setFragmentBytes:field length:sizeof(field) atIndex:0];
    [draw drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [draw endEncoding];
    auto encoder = [cmd computeCommandEncoder];
    [encoder setComputePipelineState:gpu.displace];
    [encoder setTexture:f.input atIndex:0];
    [encoder setTexture:f.field atIndex:1];
    [encoder setTexture:f.output atIndex:2];
    ae::Compute::dispatch(encoder, image_.width, image_.height);
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Electric current displacement failed");
    [f.output getBytes:temporary_.data() bytesPerRow:image_.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions
