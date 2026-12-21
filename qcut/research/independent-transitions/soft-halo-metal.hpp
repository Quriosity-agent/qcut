#pragma once

#include "ae-metal.hpp"
#include "soft-halo.hpp"

namespace qcut::transitions {
namespace {

struct HaloGPU final : ae::Compute {
  id<MTLComputePipelineState> filter;

  HaloGPU() : Compute(@R"(

float3 haloEdges(texture2d<float> input, float2 uv, float2 d) {
  float3 gradX = 0, gradY = 0;
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      float4 c = input.sample(linear, uv + d * float2(x, y));
      float3 rgb = c.rgb / (c.a + .0001f);
      gradX += rgb * float(x * (2 - abs(y)));
      gradY += rgb * float(y * (2 - abs(x)));
    }
  }
  float3 edge = saturate(sqrt(gradX * gradX + gradY * gradY));
  return input.sample(linear, uv).rgb * edge * dot(edge, float3(.299f, .587f, .114f));
}

float4 haloGlow(texture2d<float> input, float2 uv, float2 step) {
  constexpr float weight[] = {.4f, .15f, .1f, .05f};
  float4 sum = input.sample(linear, uv) * weight[0];
  for (int i = 1; i < 4; ++i) {
    float2 d = step * float(i);
    sum += weight[i] * (input.sample(linear, uv + d) + input.sample(linear, uv - d));
  }
  return sum;
}

float3 haloDisk(texture2d<float> input, float2 uv, float2 delta) {
  float3 weighted = 0, norm = 0;
  float radius = 1;
  float2 next = float2(0, 1);
  for (int j = 0; j < 120; ++j) {
    next = -.73735f * next + .67539f * float2(-next.y, next.x);
    float3 col = input.sample(linear, uv + delta * next * (radius - 1)).rgb;
    float3 square = col * col;
    float3 fourth = square * square;
    float3 importance = .4f + 539.35f * (fourth * fourth * col);
    weighted += importance * col;
    norm += importance;
    radius += 1.f / radius;
  }
  return weighted / norm;
}

float4 haloSoften(texture2d<float> input, float2 uv, float2 dir) {
  constexpr float w[] = {20, 19, 17, 15, 13, 11, 8, 5, 2};
  float4 sum = input.sample(linear, uv) * w[0];
  for (int i = 1; i <= 8; ++i) {
    float2 d = dir * float(i);
    sum += w[i] * (input.sample(linear, uv + d) + input.sample(linear, uv - d));
  }
  return sum / 200.f;
}

kernel void haloStage(texture2d<float> src [[texture(0)]], texture2d<float> other [[texture(1)]],
                      texture2d<float> base [[texture(2)]],
                      texture2d<float, access::write> dst [[texture(3)]],
                      constant float4& info [[buffer(0)]],
                      uint2 pixel [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(pixel >= size)) return;
  float2 uv = (float2(pixel) + .5f) / float2(size);
  float4 color = src.sample(linear, uv);
  float2 step = info.zw;
  switch (int(info.x)) {
    case 0:
      color = mix(color, other.sample(linear, uv), info.y);
      break;
    case 1:
      color.rgb = haloEdges(src, uv, step);
      break;
    case 2:
      color = haloGlow(src, uv, step);
      break;
    case 3: {
      float3 rgb = color.rgb / (color.a + .0001f);
      float3 edges = other.sample(linear, uv).rgb;
      color =
          float4(rgb + 1.5f * edges * (1 - rgb), 4 * (dot(rgb, float3(.299f, .587f, .114f)) - .8f));
      break;
    }
    case 4: {
      float4 img = base.sample(linear, uv);
      float4 low = other.sample(linear, uv);
      float3 contrast = color.rgb - low.rgb;
      float3 mid = mix(color.rgb, low.rgb, .6f);
      float3 delta = select(sqrt(mid) - mid, mid - mid * mid, contrast < 0);
      float3 soft = mid + 2 * contrast * delta;
      float3 glow = soft + (1 - soft) * low.rgb * low.a;
      color = float4(mix(img.rgb / (img.a + .0001f), glow, info.y) * img.a, img.a);
      break;
    }
    case 5:
      color.rgb = haloDisk(src, uv, step);
      break;
    case 6:
      color = haloSoften(src, uv, step);
      break;
  }
  dst.write(color, pixel);
}
)"), filter(compile(@"haloStage")) {}
};

}  // namespace

void SoftHalo::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const HaloGPU gpu;
    if (!gpu.filter) throw std::runtime_error("Missing soft halo kernel");
    const auto width = image_.width, height = image_.height;
    const float time = timeProgress(progress), pulse = 1 - std::abs(2 * time - 1);
    const float power = .8f * pulse;
    const auto region = MTLRegionMake2D(0, 0, width, height);
    auto texture = [&](float factor) {
      auto desc = [MTLTextureDescriptor
          texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                       width:std::max(1u, unsigned(width * factor))
                                      height:std::max(1u, unsigned(height * factor))
                                   mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      auto result = [gpu.device newTextureWithDescriptor:desc];
      if (!result) throw std::runtime_error("Cannot allocate soft halo surface");
      return result;
    };
    auto left = texture(1), right = texture(1), mix = texture(1);
    [left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:4 * width];
    [right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:4 * width];
    auto command = [gpu.queue commandBuffer];
    auto apply = [&](int op, id<MTLTexture> input, id<MTLTexture> target,
                     id<MTLTexture> other = nil, float param = 0, float dx = 0, float dy = 0) {
      auto enc = [command computeCommandEncoder];
      if (!enc) throw std::runtime_error("Missing soft halo encoder");
      [enc setComputePipelineState:gpu.filter];
      [enc setTexture:input atIndex:0];
      [enc setTexture:other ? other : input atIndex:1];
      [enc setTexture:op == 4 ? mix : input atIndex:2];
      [enc setTexture:target atIndex:3];
      const float info[] = {float(op), param, dx, dy};
      [enc setBytes:info length:sizeof(info) atIndex:0];
      ae::Compute::dispatch(enc, target.width, target.height);
    };
    apply(0, left, mix, right, smoothStep(.3f, .7f, time));
    auto soft = texture(.5), tmp = texture(.5), edges = texture(.5);
    auto glow = [&](id<MTLTexture> src, float radius) {
      apply(2, src, tmp, nil, 0, 4.8f * radius / width, 0);
      apply(2, tmp, soft, nil, 0, 0, 4.8f * radius / height);
    };
    apply(1, mix, soft, nil, 0, 3.6f / width, 3.6f / height);
    glow(soft, 2);
    glow(soft, 1);
    apply(3, mix, edges, soft);
    glow(edges, 3);
    glow(soft, 1.5);
    apply(4, edges, left, soft, .5f * pulse);
    // The aperture is evaluated on a shrinking target before full-size separable filtering.
    auto small = texture(1 - .3f * power);
    const float ratio = std::max(width, height) / float(std::min(width, height));
    const float unit = std::min(width, height) / 720.f;
    const float step = .7f * power * ratio * unit;
    apply(5, left, small, nil, 0, step / width, -step / height);
    apply(6, small, right, nil, 0, .375f * power * unit / width, 0);
    apply(6, right, left, nil, 0, 0, .375f * power * unit / height);
    if (!ae::Compute::complete(command)) throw std::runtime_error("Soft halo failed");
    [left getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
  }
}
}  // namespace qcut::transitions
