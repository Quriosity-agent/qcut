#include "metal-surfaces.hpp"
#include "page-turn.hpp"

namespace qcut::transitions {
namespace {

NSString* const source = @R"(
struct PageVertex {
  float4 position [[position]];
  float2 uv;
};

vertex PageVertex pageCorner(uint id [[vertex_id]]) {
  float2 uv = float2(id % 2, id / 2);
  return {float4(uv * float2(2, -2) + float2(-1, 1), .5f, 1), uv};
}

constant float radius = .5f / M_PI_F;
constant float sine = .17364817767f;
constant float cosine = .98480775301f;

float2 project(float axis, float arc) {
  return float2(fma(-cosine, arc, fma(-sine, axis, .985f)),
                fma(-sine, arc, fma(cosine, axis, .985f)));
}

bool onPage(float2 uv) { return all(uv >= 0) && all(uv <= 1); }

float border(float2 uv) {
  float2 d = .5f - abs(uv - .5f);
  return all(d < 0) ? length(d) : min(abs(d.x), abs(d.y));
}

float feather(float gap) {
  float amount = max(0.f, 1 - 256 * gap);
  return amount * amount * amount;
}

float penumbra(float2 uv, float depth) {
  return (.5f - length(uv - .5f) / 1.42f) * (-depth * depth * depth);
}

fragment float4 pageColor(PageVertex point [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant float2& phase [[buffer(0)]]) {
  float2 uv = point.uv;
  float travel = phase.x;
  float rotated = fma(-cosine, uv.x, fma(-sine, uv.y, .89f));
  float axis = fma(-sine, uv.x, fma(cosine, uv.y, -.801f));
  float depth = (rotated - travel) / radius;
  float4 left = a.sample(linear, uv);
  if (depth > 1) return left;
  float4 right = b.sample(linear, uv);
  if (depth <= -2) return float4(right.rgb, 1);
  if (depth < -1) {
    float reflected = -2 - depth;
    float2 sheet = project(axis, travel - acos(-reflected) * radius);
    if (onPage(sheet)) right.rgb -= penumbra(sheet, reflected);
    return float4(right.rgb, 1);
  }

  float angle = acos(depth);
  float center = 2 * M_PI_F * travel;
  float4 through = left;
  if (depth <= 0) {
    float2 front = project(axis, precise::divide(M_PI_F - angle + center, 2 * M_PI_F));
    through = onPage(front) ? a.sample(linear, front) * (1 - feather(border(front))) : right;
  }
  if (travel < 0 || (travel < .5f && rotated > phase.y)) return through;

  float2 back = project(axis, precise::divide(angle + center - M_PI_F, 2 * M_PI_F));
  float gap = border(back);
  through.rgb -= travel * max(0.f, 1.f / 3 - 10 * gap);
  if (!onPage(back)) return through;
  float4 paper = a.sample(linear, back);
  float amount = 1 - abs(depth);
  paper.rgb = (paper.r + paper.g + paper.b) / 15.f + .4f * (1 + pow(amount, .2f));
  float4 under = depth < 0 ? float4(0, 0, 0, penumbra(back, depth)) : left;
  float4 rim = mix(paper, under, feather(amount * radius));
  return mix(rim, through, feather(gap));
}
)";

struct PagePipeline : ae::Compute {
  id<MTLRenderPipelineState> pipeline;
  PagePipeline() : Compute(source), pipeline(raster(@"pageCorner", @"pageColor")) {}
};

}  // namespace

bool metalPageTurn(const Sampler& image, Pixels a, Pixels b, Output out,
                   float travel, float frontBoundary) {
  @autoreleasepool {
    static const PagePipeline gpu;
    return ae::drawPair(gpu, gpu.pipeline, image, a, b, out,
                        std::array{travel, frontBoundary});
  }
}

}  // namespace qcut::transitions
