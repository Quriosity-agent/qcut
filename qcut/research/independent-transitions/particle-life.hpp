#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const particleLife = @R"(
// Derive the phase from the cut clock, never from the previous draw. End states
// stay sampleable when a particle has already revealed its destination.
struct Life {
  float age;
  float phase;
  bool alive;

  float envelope(float attack, float release) const {
    if (!alive) return 0;
    float rise = attack > 0 ? smoothstep(0.f, attack, phase) : 1.f;
    return rise * (release > 0 ? smoothstep(0.f, release, 1 - phase) : 1.f);
  }

  float2 move(float2 origin, float2 velocity, float2 acceleration = float2(0)) const {
    return origin + velocity * age + .5f * acceleration * age * age;
  }
};

Life emitAt(float now, float birth = 0.f, float lifetime = 1.f) {
  if (lifetime <= 0) return {0.f, 0.f, false};
  float age = clamp(now - birth, 0.f, lifetime);
  return {age, age / lifetime, now >= birth && now < birth + lifetime};
}

float seed(float2 cell) {
  return fract(sin(dot(cell, float2(12.9898f, 78.233f))) * 43758.5453f);
}

float2 randomVelocity(float2 key, float spread) {
  return (float2(seed(key + 1), seed(key + 2)) - .5f) * spread;
}
)";

}  // namespace qcut::transitions::projected
