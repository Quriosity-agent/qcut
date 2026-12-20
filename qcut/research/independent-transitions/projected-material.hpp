#pragma once

#include <algorithm>
#include <cmath>
#include <numbers>
#include <string_view>

namespace qcut::transitions::projected {

enum class Backdrop : unsigned { Clear, Black, Opaque, Direct };
enum class Mesh : unsigned { Strips, Quad, ReverseQuad };
enum class Timing { Centered, Delayed, Full, Linear, Offset, Sand };
enum class Envelope : unsigned { Standard, Short, Direct };

// Byte layout shared with the vertex and fragment functions.
struct Stage {
  unsigned preset;
  Backdrop backdrop;
  Mesh mesh;
  Envelope envelope;
  float clock, scale = 0, gain = 1;
};
static_assert(sizeof(Stage) == 28);

struct Material {
  std::string_view id;
  const char* kernel;
  Backdrop backdrop;
  Timing timing = Timing::Centered;
  Envelope envelope = Envelope::Standard;
  Mesh mesh = Mesh::Strips;

  Stage sample(unsigned index, double progress) const {
    double tick = std::round(progress * 1e6);
    Stage stage{index, backdrop, mesh, envelope, 0};
    if (timing == Timing::Sand) {
      auto ease = [tick](double begin, double duration) {
        const double x = std::clamp((tick - begin) / duration, 0., 1.);
        return .5 - .5 * std::cos(x * std::numbers::pi);
      };
      const double rise = ease(50000, 310000);
      const double peak = ease(360000, 280000);
      const double fall = ease(640000, 310000);
      stage.clock = .38 * rise + .34 * peak + .28 * fall;
      stage.scale = .62 * rise + .16 * peak - .78 * fall;
      stage.gain = 1 + .32 * rise + .23 * peak - .55 * fall;
      return stage;
    }
    // Independent tweens start at 1 and 2 µs in a two-second composition.
    if ((timing == Timing::Delayed || timing == Timing::Full) && tick != 500000)
      tick -= tick < 500000 ? .5 : 1;
    if (timing == Timing::Offset) tick -= .5;
    const double lead = timing == Timing::Centered || timing == Timing::Delayed ? 150000 : 0;
    stage.clock = std::clamp((tick - lead) / (1e6 - 2 * lead), 0., 1.);
    return stage;
  }
};

}  // namespace qcut::transitions::projected
