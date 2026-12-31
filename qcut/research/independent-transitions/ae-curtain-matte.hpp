#pragma once
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

// The upper layer uses eight concentric tests at a fixed six-pixel radius.
// A summed-area map removes flat interiors and empty background from both passes.
class CurtainMatte {
  struct Tap {
    int x, y, weight;
    float fx, fy;
  };
  static auto makeTaps() {
    std::array<Tap, 288> samples{};
    std::size_t index = 0;
    for (int r = 1; r <= 8; ++r) {
      for (int j = 0; j < 8 * r; ++j) {
        const double angle = j * 6.283185307179586 / (8 * r);
        const float x = std::nearbyint(192 * r * std::cos(angle)) / 256;
        const float y = std::nearbyint(192 * r * std::sin(angle)) / 256;
        const int dx = std::floor(x), dy = std::floor(y);
        samples[index++] = {dx, dy, 9 - r, x - dx, y - dy};
      }
    }
    return samples;
  }

  // For an opaque video every tap sees one of sixteen binary 2x2 patches.
  // Group taps by cell, retaining the half-texel cutoff at each viewport edge.
  struct Votes {
    std::uint16_t value[3][3][16]{};
  };
  static auto makeVotes() {
    std::array<Votes, 144> cells{};
    for (auto tap : makeTaps()) {
      const int x = std::min(tap.x, 5), y = std::min(tap.y, 5);
      const float fx = tap.fx + (tap.x - x), fy = tap.fy + (tap.y - y);
      auto& votes = cells[(y + 6) * 12 + x + 6];
      for (int pattern = 0; pattern < 16; ++pattern) {
        const float top = (pattern & 1) * (1 - fx) + ((pattern >> 1) & 1) * fx;
        const float bottom = ((pattern >> 2) & 1) * (1 - fx) + ((pattern >> 3) & 1) * fx;
        if (top * (1 - fy) + bottom * fy < .5f) continue;
        for (int r = 0; r < 3; ++r)
          for (int c = 0; c < 3; ++c) {
            if ((r == 1 && fy < .5f) || (r == 2 && fy > .5f) || (c == 1 && fx < .5f) ||
                (c == 2 && fx > .5f))
              continue;
            votes.value[r][c][pattern] += tap.weight;
          }
      }
    }
    return cells;
  }

  int binaryVotes(int x, int y, Pixels pixels) const {
    static const auto cells = makeVotes();
    int score = 0;
    for (int j = std::max(-1, y - 6); j < std::min(height_, y + 6); ++j) {
      const int top = std::max(0, j) * width_, bottom = std::min(height_ - 1, j + 1) * width_;
      const int row = j < 0 ? 1 : j + 1 == height_ ? 2 : 0;
      for (int i = std::max(-1, x - 6); i < std::min(width_, x + 6); ++i) {
        const int left = std::max(0, i), right = std::min(width_ - 1, i + 1);
        const int col = i < 0 ? 1 : i + 1 == width_ ? 2 : 0;
        const auto bit = [&](int a) { return pixels[4 * a + 3] & 1; };
        const int pattern = bit(top + left) + 2 * bit(top + right) + 4 * bit(bottom + left) +
                            8 * bit(bottom + right);
        score += cells[(j - y + 6) * 12 + i - x + 6].value[row][col][pattern];
      }
    }
    return score;
  }

  int width_ = 0, height_ = 0;
  bool binary_ = true;
  std::vector<int> sums_;

  int sum(int x, int y, int radius) const {
    const int x0 = std::max(0, x - radius), x1 = std::min(width_, x + radius + 1);
    const int y0 = std::max(0, y - radius), y1 = std::min(height_, y + radius + 1);
    const auto at = [&](int i, int j) { return sums_[j * (width_ + 1) + i]; };
    return at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0);
  }

 public:
  void prepare(const Sampler& image, Pixels cloth) {
    binary_ = true;
    width_ = int(image.width);
    height_ = int(image.height);
    const int pitch = width_ + 1;
    sums_.resize(pitch * (height_ + 1));
    std::fill_n(sums_.begin(), pitch, 0);
    for (int y = 0; y < height_; ++y) {
      int row = 0;
      sums_[(y + 1) * pitch] = 0;
      for (int x = 0; x < width_; ++x) {
        const auto alpha = cloth[4 * (y * width_ + x) + 3];
        if (alpha && alpha != 255) binary_ = false;
        row += (alpha != 0) + (alpha == 255);
        sums_[(y + 1) * pitch + x + 1] = sums_[y * pitch + x + 1] + row;
      }
    }
  }

  int uniform(int x, int y, int radius) const {
    const int total = sum(x, y, radius);
    const int span = 2 * radius + 1;
    if (!total) return 0;
    return total == 2 * span * span ? 255 : -1;
  }

  bool visible(int x, int y, int reach) const {
    // The 70% blur target contributes to pixels up to two source texels away.
    return sum(x, y, 6) != 2 * 13 * 13 && sum(x, y, reach) != 0;
  }

  float opacity(int x, int y, Pixels cloth) const {
    // The first six rings provide 784 of 960 votes, enough to saturate the matte.
    // At radius 4.5 the last half-texel still meets the inclusive alpha threshold.
    const int flat = uniform(x, y, 4);
    if (flat >= 0) return flat / 255.f;
    if (binary_) return smoothStep(.80f, .81f, binaryVotes(x, y, cloth) / 960.f);
    static const auto taps = makeTaps();
    const auto alpha = [&](int i, int j) {
      i = std::clamp(i, 0, width_ - 1);
      j = std::clamp(j, 0, height_ - 1);
      return cloth[4 * (j * width_ + i) + 3];
    };
    int covered = 0;
    for (auto tap : taps) {
      const int i = x + tap.x, j = y + tap.y;
      const float u = i + tap.fx + .5f, v = j + tap.fy + .5f;
      if (u < 0 || u > width_ || v < 0 || v > height_) continue;
      const float a = alpha(i, j) * (1 - tap.fx) + alpha(i + 1, j) * tap.fx;
      const float b = alpha(i, j + 1) * (1 - tap.fx) + alpha(i + 1, j + 1) * tap.fx;
      if (a * (1 - tap.fy) + b * tap.fy >= 127.5f) covered += tap.weight;
    }
    return smoothStep(.80f, .81f, covered / 960.f);
  }
};

}  // namespace qcut::transitions::ae
