#include "particle-effect.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions {
namespace {

struct Scene {
  float t, width, height, radius;
};

NSString* const source = @R"(
struct Scene {
  float t, width, height, radius;
};

// 3D simplex noise. The permutation domain repeats every 289 lattice cells.
float4 permute(float4 v) {
  float4 value = v * (34 * v + 1);
  return value - 289 * floor(value / 289.f);
}

float contribution(float key, float3 point) {
  float2 xy = float2(floor(key / 7), key - floor(key / 7) * 7) * (2.f / 7) - 13.f / 14;
  float z = 1 - abs(xy.x) - abs(xy.y);
  if (z <= 0) xy -= 2 * floor(xy) + 1;
  float3 g = float3(xy, z);
  g *= 1.792842865f - .8537347317f * dot(g, g);
  return dot(g, point);
}

float simplex(float3 p) {
  float3 base = floor(p + dot(p, float3(1.f / 3)));
  float3 a = p - base + dot(base, float3(1.f / 6));
  float3 rank = step(a.yzx, a);
  float3 lo = min(rank, 1 - rank.zxy), hi = max(rank, 1 - rank.zxy);
  float3 b = a - lo + 1.f / 6, c = a - hi + 1.f / 3, d = a - .5f;
  base -= 289 * floor(base / 289.f);
  float4 keys = 0;
  for (uint i = 0; i < 3; ++i) {
    uint axis = 2 - i;
    keys = permute(keys + base[axis] + float4(0, lo[axis], hi[axis], 1));
  }
  keys -= 49 * floor(keys / 49.f);
  float4 w = max(.6f - float4(dot(a, a), dot(b, b), dot(c, c), dot(d, d)), 0.f);
  w *= w;
  return dot(w * w, float4(contribution(keys.x, a), contribution(keys.y, b),
                           contribution(keys.z, c), contribution(keys.w, d)));
}

float cubic(float t, float a, float b) {
  float s = 3 * (1 - t);
  return a * (s * (1 - t) * t) + b * (s * t * t) + t * t * t;
}

float travel(float t) {
  return cubic(t < .5f ? 1.7f * t : .85f + (t - .5f) * .3f, .69f, 1);
}

float2 aspect(Scene p) {
  float ratio = p.width / p.height;
  return max(float2(1 / ratio, ratio), 1.f);
}

float2 rotate2(float2 v, float angle) {
  float c = cos(angle), s = sin(angle);
  return float2(v.x * c - v.y * s, v.x * s + v.y * c);
}

struct Point {
  float4 position [[position]];
  float2 local, sampleAt;
};

vertex Point scatter(uint id [[vertex_id]], constant Scene& p [[buffer(0)]]) {
  // Constant division rounds each layer independently. Multiplication by a
  // cached reciprocal changes the permutation of distant particles.
  constexpr float depths[] = {0, 1.f/12, 2.f/12, 3.f/12, 4.f/12, 5.f/12, 6.f/12,
                              7.f/12, 8.f/12, 9.f/12, 10.f/12, 11.f/12, 1};
  const float2 corners[] = {{-1,1},{1,-1},{1,1},{-1,1},{-1,-1},{1,-1}};
  float2 corner = corners[id % 6];
  uint cell = id / 6;
  float2 index = float2(cell % 21, cell / 21 % 21);
  // Geometry and shader use different radii. A rounded float at the vertex
  // boundary affects the later noise field, especially near the optical axis.
  float2 center = fma(index * 2 + 1, 1.f / 21, -1.f);
  float2 edge = fma(corner, 1.f / 21, center);
  float2 stretch = aspect(p);
  float3 v = float3((edge - corner * p.radius) * stretch, depths[cell / 441]);
  v.x = fma(4.2000003f, simplex(v * 50), v.x);
  v.y = fma(4.2000003f, simplex(v.yzx * 50), v.y);
  float distance = length(v.xy);
  float radial = .3f + .7f * saturate(distance);
  v.xy *= radial;
  v.z = fma(2.1000001f, simplex(v.zxy * 50), v.z);
  v.z = v.z * 12 + 2.7f;
  float t = travel(p.t);
  float depth = mix(v.z - 12 * t, mix(v.z, .01f * (1 - radial) * v.z, t), t);
  float2 xy = rotate2(v.xy / stretch, 2.5f * (1 - t)) * stretch;
  float swell = mix(1.f, .8f * distance + .2f, cubic(saturate(2 * p.t), .01f, .63f));
  float size = .5f * swell * p.radius * (21 * simplex(100 * v) + .5f);
  xy += stretch * corner * mix(5 * size, .4f * size, cubic(p.t, .65f, 1));
  float2 screen = float2(3, -3) * xy / (3 - depth);
  return {float4(screen, (2.9f - depth) / 3.51f, 1), corner * .5f + .5f, v.xy};
}

fragment float4 disc(Point point [[stage_in]], texture2d<float> b [[texture(0)]],
                     constant Scene& p [[buffer(0)]]) {
  if (length(point.local - .5f) > .5f) discard_fragment();
  float2 center = point.sampleAt * float2(.5f, -.5f) + .5f;
  float footprint = .007f * (1 - smoothstep(.9f, 1.f, p.t));
  float3 color = 0;
  for (int i = -2; i <= 2; ++i)
    for (int j = -2; j <= 2; ++j)
      color += b.sample(linear, center + float2(i, j) * footprint).rgb;
  return float4(color / 25, 1);
}

struct Quad {
  float4 position [[position]];
  float2 uv, left, right;
};

vertex Quad plane(uint id [[vertex_id]], constant Scene& p [[buffer(0)]]) {
  const float2 corners[] = {{0,0},{1,0},{1,1},{0,0},{1,1},{0,1}};
  float2 uv = corners[id], scale = aspect(p), axis = (uv - .5f) / scale;
  float push = cubic(p.t, 0, 1), pull = 1 - travel(p.t);
  float2 left = rotate2(axis, -2 * push) * scale * (1 + 7 * push);
  float2 right = rotate2(axis, -2.5f * pull) * scale / (1 + 2 * pull);
  return {float4(uv * 2 - 1, .5f, 1), uv, left + .5f, right + .5f};
}

float2 fold(float2 v) {
  v.y = 1 - v.y;
  float2 p = select(select(v, .99f * (2 - v), v >= 1), -.99f * v, v <= 0);
  return float2(p.x, 1 - p.y);
}

fragment float4 layers(Quad plane [[stage_in]], float4 previous [[color(0)]],
                       texture2d<float> points [[texture(0)]], texture2d<float> a [[texture(1)]],
                       texture2d<float> b [[texture(2)]], constant Scene& p [[buffer(0)]]) {
  float4 top = points.sample(linear, float2(plane.uv.x, 1 - plane.uv.y));
  float4 left = a.sample(linear, fold(plane.left)), right = 0;
  float radius = .01f * (1 - smoothstep(.5f, .8f, p.t));
  for (int i = -1; i <= 1; ++i)
    for (int j = -1; j <= 1; ++j)
      right += b.sample(linear, fold(plane.right + float2(i, j) * radius));
  float4 back = mix(left, right / 9, smoothstep(.25f, .4f, p.t));
  float opacity = smoothstep(.01f, .22f, p.t) * (1 - smoothstep(.65f, 1.f, p.t));
  float4 color = mix(back, top, top.a * opacity);
  return mix(previous, color, color.a);
}

fragment float4 streak(Quad plane [[stage_in]], texture2d<float> src [[texture(0)]],
                       constant Scene& p [[buffer(0)]]) {
  float2 dir = .5f - plane.uv;
  float d = length(dir);
  float falloff = mix(sqrt(d), d * d, smoothstep(.4f, .7f, p.t));
  float gain = smoothstep(.05f, .2f, p.t) * (1 - smoothstep(.25f, .95f, p.t));
  float3 sum = 0;
  for (int i = 0; i < 15; ++i)
    sum += src.sample(linear, plane.uv + dir * (.02f * i * gain * falloff)).rgb;
  return float4(sum / 15, 1);
}
)";

struct Pipelines : ae::Compute {
  id<MTLRenderPipelineState> particles, layers, streak;
  Pipelines() : Compute(source), particles(raster(@"scatter", @"disc")),
      layers(raster(@"plane", @"layers")), streak(raster(@"plane", @"streak")) {}
};

}  // namespace

struct ParticleField::Frames {
  bool started = false;
  id<MTLTexture> left, right, points, composite, output;
  bool prepare(id<MTLDevice> device, const Sampler& image) {
    if (left && right && points && composite && output) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageRenderTarget;
    output = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    points = [device newTextureWithDescriptor:desc];
    composite = [device newTextureWithDescriptor:desc];
    return left && right && points && composite && output;
  }
};

ParticleField::ParticleField(std::size_t width, std::size_t height)
    : image_(width, height), frames_(std::make_unique<Frames>()) {}

ParticleField::~ParticleField() = default;

void ParticleField::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const Pipelines gpu;
    auto& f = *frames_;
    if (!gpu.particles || !gpu.layers || !gpu.streak || !f.prepare(gpu.device, image_))
      throw std::runtime_error("Particle rendering needs Metal");
    const auto area = MTLRegionMake2D(0, 0, image_.width, image_.height);
    const auto pitch = image_.width * 4;
    [f.left replaceRegion:area mipmapLevel:0 withBytes:a.data() bytesPerRow:pitch];
    [f.right replaceRegion:area mipmapLevel:0 withBytes:b.data() bytesPerRow:pitch];
    const Scene scene{timeProgress(progress), float(image_.width), float(image_.height), .047619f};
    auto cmd = [gpu.queue commandBuffer];
    auto draw = [&](id<MTLRenderPipelineState> pipeline, id<MTLTexture> target, id<MTLTexture> input,
                    unsigned count) {
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = target;
      // The composite accumulates transparent input within a cut. A new cut starts clear.
      const bool retain = target == f.composite && f.started;
      pass.colorAttachments[0].loadAction = retain ? MTLLoadActionLoad : MTLLoadActionClear;
      pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto encoder = [cmd renderCommandEncoderWithDescriptor:pass];
      if (!encoder) throw std::runtime_error("Particle encoder unavailable");
      [encoder setRenderPipelineState:pipeline];
      [encoder setVertexBytes:&scene length:sizeof(scene) atIndex:0];
      [encoder setFragmentBytes:&scene length:sizeof(scene) atIndex:0];
      [encoder setFragmentTexture:input atIndex:0];
      if (pipeline == gpu.layers) {
        [encoder setFragmentTexture:f.left atIndex:1];
        [encoder setFragmentTexture:f.right atIndex:2];
      }
      [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:count];
      [encoder endEncoding];
    };
    draw(gpu.particles, f.points, f.right, 21 * 21 * 13 * 6);
    draw(gpu.layers, f.composite, f.points, 6);
    draw(gpu.streak, f.output, f.composite, 6);
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Particle render failed");
    f.started = true;
    [f.output getBytes:out.data() bytesPerRow:pitch fromRegion:area mipmapLevel:0];
  }
}

namespace ae {

// This field is immutable across seeks. Compile it only when the dust graph is used.
bool metalDustField(Output out) {
  constexpr std::size_t side = 256;
  if (out.size() != side * side * 4) return false;
  @autoreleasepool {
    struct DustField : Compute {
      DustField() : Compute(@R"(
float2 dustGradient(float2 cell, float variant) {
  float2 z = fract(cell * 1324.518f);
  z += dot(z, z.yx + 22.541f);
  float phase = fract((z.x + z.y) * z.y);
  float2 angles;
  for (int index = 0; index <= 1; ++index) {
    float2 seed = fract(cell * (17.266f + index + .40155f * variant));
    seed += dot(seed, seed.yx + 7.717f) * .7f;
    angles[index] = fract((seed.x + seed.y + .2615f) * seed.x + phase);
  }
  float angle = mix(angles.x, angles.y + .5f, smoothstep(0.f, 1.f, phase * .5f)) * 6.28318f;
  float radius = mix(.85f, 1.f, smoothstep(0.f, 1.f, fract(phase * .3f * 7.6725f)));
  return radius * float2(cos(angle), sin(angle));
}

float dustBand(float2 at, float variant) {
  float2 base = floor(at);
  float2 d = fract(at), smooth = smoothstep(0.f, 1.f, d);
  float2 row;
  for (int i = 0; i <= 1; ++i) {
    float2 corner = float2(0, i);
    float left = dot(dustGradient(base + corner, variant), d - corner);
    corner.x = 1;
    float right = dot(dustGradient(base + corner, variant), d - corner);
    row[i] = mix(left, right, smooth.x);
  }
  return mix(row[0], row[1], smooth.y);
}

kernel void dustField(texture2d<float, access::write> out [[texture(0)]],
                      constant float4& settings [[buffer(0)]],
                      uint2 pixel [[thread_position_in_grid]]) {
  float2 p = (float2(pixel.x, 255 - pixel.y) + .5f) / 256 - 10;
  float2 value = 0;
  float weight = 1, norm = 0;
  for (int octave = 0; octave < 8; ++octave) {
    // Recenter before both uses. Moving this to the end loses a subpixel
    // when the next octave crosses a power of two.
    float2 center = fma(p, settings.w, -.5f) + .5f;
    float2 at = octave ? center * (settings.x * settings.y) : p * settings.x;
    float2 sample = float2(dustBand(at, 3.11f), dustBand(at, 10.71f));
    value += (.5f + sample * .5f) * weight;
    norm += weight;
    if (octave > 0) p = center * settings.y;
    weight *= settings.z;
  }
  float2 encoded = saturate(value / norm) * 255;
  float2 high = floor(encoded) / 255, low = fract(encoded);
  out.write(float4(high.x, low.x, high.y, low.y), pixel);
}
)") {}
      id<MTLComputePipelineState> pipeline = compile(@"dustField");
    };
    const DustField gpu;
    if (!gpu.pipeline || !supportsSharedTextures(gpu.device)) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:side height:side mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderWrite;
    auto field = [gpu.device newTextureWithDescriptor:desc];
    auto cmd = [gpu.queue commandBuffer];
    auto encoder = [cmd computeCommandEncoder];
    if (!field || !encoder) return false;
    // Frequency, octave ratio, persistence and square-pixel aspect.
    constexpr float settings[] = {7.2f, 100.f * (1.f / 56), .6f, 1.f};
    [encoder setComputePipelineState:gpu.pipeline];
    [encoder setTexture:field atIndex:0];
    [encoder setBytes:settings length:sizeof(settings) atIndex:0];
    Compute::dispatch(encoder, side, side);
    if (!Compute::complete(cmd)) return false;
    [field getBytes:out.data() bytesPerRow:side * 4 fromRegion:MTLRegionMake2D(0, 0, side, side)
         mipmapLevel:0];
    return true;
  }
}

}  // namespace ae

}  // namespace qcut::transitions
