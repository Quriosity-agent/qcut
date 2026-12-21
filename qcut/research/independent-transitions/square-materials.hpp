#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const squareMaterials = @R"(
float4 emberSquare(Field f) {
  // The square reveal has no noise map in this preset. Its mask is a
  // Chebyshev distance field with a warm rim at the leading edge.
  float t = f.t;
  float enter = t <= .03f ? 0 : saturate((t - .025f) / .075f);
  float spread = t <= .105f ? 0 : saturate((t - .1f) / .8f);
  float radius = .05f * (1 - cos(M_PI_F * enter)) + .4f * (1 - cos(M_PI_F * spread));
  float2 d = abs(f.uv - .5f);
  float mask = 1 - smoothstep(0.f, .1f, max(d.x, d.y) - radius);
  float rim = smoothstep(.05f, .25f, mask) * (1 - smoothstep(0.f, .1f, mask));
  float4 c = mix(f.a, f.b, mask);
  c.rgb = mix(c.rgb, float3(1, .4f, .2f), rim * .8f);
  return c;
}
)";

}  // namespace qcut::transitions::projected
