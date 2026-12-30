#pragma once

#include "ae-keyframes.hpp"
#include "ae-streak-filter.hpp"

namespace qcut::transitions {

class SoftMemory {
  struct Streak {
    double start, end, last, from, to;
    bool vertical;
    ae::Easing ease;
  };
  static constexpr ae::Easing fast{.06, 0, .16, 1}, smooth{1./3, 0, 2./3, 1};
  static constexpr Streak streaks[] = {
      {.28, .44, .52, 500, 0, false, fast},
      {.76, .92, .96, 500, 0, true, fast},
      {1.08, 1.28, 1.28, 0, 500, false, smooth},
      {1.28, 1.68, 1.48, 200, 0, false, fast},
      {1.68, 1.8, 1.84, 500, 0, true, {.0001, 0, 0, 1}},
  };

  static double pulse(double time, double start, double up, double down, double end) {
    if (time <= start || time >= end) return 0;
    if (time < up) return smooth.sample((time - start) / (up - start));
    return time < down ? 1 : 1 - smooth.sample((time - down) / (end - down));
  }

  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> reduced_, filtered_, mask_;

  // Every pass is an RGBA8 target, so each one rounds like the GPU store.
  static Color store(Color bytes) {
    for (auto& v : bytes) v = rgba8::toByte(v / 255);
    return bytes;
  }

  static Color resample(const Sampler& from, Pixels src, const Sampler& to, float x, float y) {
    return rgba8::sampleBytesXY(from, src, x / to.width * from.width, y / to.height * from.height);
  }

  static void shrink(const Sampler& full, Pixels src, const Sampler& size, Output dst) {
    ae::parallelPass(size, dst, [&](float x, float y, std::size_t) {
      return store(resample(full, src, size, x, y));
    });
  }

 public:
  SoftMemory(std::size_t width, std::size_t height) : image_(width, height),
      reduced_(width * height * 4), filtered_(reduced_.size()), mask_(reduced_.size()) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double t = progress * 2;
    Pixels source = t < 1.28 ? a : b;
    for (const auto& s : streaks) {
      if (t < s.start || t >= s.end) continue;
      const float amount = t >= s.last ? s.to : std::lerp(s.from, s.to, s.ease.sample((t - s.start) / (s.last - s.start)));
      const auto size = ae::GaussianBlur(image_, amount, true).size;
      shrink(image_, source, size, reduced_);
      ae::streakFilter(image_, size, reduced_, image_, out, amount, s.vertical);
      source = out;
      break;
    }
    const float high = 255 * (pulse(t, .16, .28, .44, .6) + pulse(t, .6, .76, .76, .92) +
                              pulse(t, .92, 1.08, 1.28, 1.44) + pulse(t, 1.56, 1.76, 1.76, 1.92));
    if (t < .16 || (high <= 51 && opaque)) {
      if (source.data() != out.data()) std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    ae::parallelPass(image_, mask_, [&](float, float, std::size_t offset) {
      Color c = readColor(source, offset);
      float sum = 0;
      for (int i = 0; i < 3; ++i) if (c[i] > 51 && c[i] <= high) sum += (c[i] - 51) * 1.25f;
      const float factor = sum / std::max(1.f, c[0] + c[1] + c[2]);
      for (int i = 0; i < 3; ++i) c[i] *= factor;
      return store(c);
    });
    const float glow = 50 + 50 * pulse(t, 1.16, 1.28, 1.44, 1.56);
    const auto size = ae::GaussianBlur(image_, glow, true).size;
    shrink(image_, mask_, size, reduced_);
    ae::streakFilter(image_, size, reduced_, size, filtered_, glow, false, true);
    ae::streakFilter(image_, size, filtered_, size, reduced_, glow, true, true);
    // The composite samples the reduced bloom itself; it has no full-size target.
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t offset) {
      Color c = readColor(source, offset);
      const auto bloom = resample(size, reduced_, image_, x, y);
      for (int i = 0; i < 4; ++i) c[i] += bloom[i] * (1 - c[i] / 255);
      return store(c);
    });
  }
};

}  // namespace qcut::transitions
