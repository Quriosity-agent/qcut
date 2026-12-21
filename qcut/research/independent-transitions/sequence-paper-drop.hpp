#pragma once

#include "ae-archive.hpp"

namespace qcut::transitions {

class PaperDrop {
  using Texture = ae::MediaArchive::Texture;
  struct Pose {
    float dx, dy, scale, radians;
  };
  struct Stage {
    Pose left, middle, right;
    float front, back;
  };

  // The animation samples a 39-frame composition in discrete 25/8-frame steps.
  static constexpr Pose still{0, 0, 1, 0};
  static constexpr Pose lean{-0.01381781f, 0.00250815f, 1, 0.0872665f};
  static constexpr Pose endLeft{-0.095f, 1.167f, 1.05f, -0.6457718f};
  static constexpr Pose endMiddle{0.01118219f, 1.08250815f, 1.08f, 0.5759587f};
  static constexpr Pose endRight{0, 1.108f, 1.05f, 0.5235988f};
  static constexpr Stage stages[] = {
    {still, lean, still, 0.0000145f, 0.9490196f},
    {still, lean, still, 0.3804659f, 0.9490196f},
    {still, lean, still, 0.7609425f, 0.9490196f},
    {{0, 0, 1.0320702f, 0},
     {-0.01274809f, 0.04871992f, 1.0513124f, 0.108177f}, still, 0.9490196f, 0.9490196f},
    {{0, 0, 1.05f, 0},
     {-0.00603294f, 0.33881454f, 1.08f, 0.2394427f}, still, 0.9490196f, 0.9490196f},
    {{-0.00719645f, 0.08840268f, 1.05f, -0.0424819f},
     {0.00303193f, 0.73041683f, 1.08f, 0.4166399f},
     {-0.00000278f, 0.00001537f, 1.05f, 0.000007f}, 0.9490196f, 0.9490196f},
    {{-0.02635634f, 0.32376682f, 1.05f, -0.1461144f},
     {0.00993656f, 1.02869686f, 1.08f, 0.5516094f},
     {-0.00561014f, 0.1090055f, 1.05f, 0.0498936f}, 0.9490196f, 0.9490196f},
    {{-0.05106734f, 0.62732195f, 1.05f, -0.282232f}, endMiddle, {0.04214733f, 0.36678688f, 1.05f, 0.1689357f}, 0.9490196f, 0.8680429f},
    {{-0.07486384f, 0.91964312f, 1.05f, -0.4343103f}, endMiddle, {0.09626369f, 0.68340007f, 1.05f, 0.3149425f}, 0.9490196f, 0.6889887f},
    {{-0.09130686f, 1.12163273f, 1.05f, -0.5830323f}, endMiddle, {0.05865744f, 0.95408561f, 1.05f, 0.4457232f}, 0.9490196f, 0.5099265f},
    {endLeft, endMiddle, {0.00339686f, 1.09908679f, 1.05f, 0.5190871f}, 0.9490196f, 0.3309036f},
    {endLeft, endMiddle, endRight, 0.9490196f, 0.1518392f},
    {endLeft, endMiddle, endRight, 0.9490196f, 0},
  };

  struct Transform {
    float x, y, c, s;
    Transform(const Sampler& size, Pose p)
        : x(size.width * (.5f + p.dx)),
          y(size.height * (.5f + p.dy * (size.width >= size.height ? 1.1f : 1.f))),
          c(std::cos(p.radians) / p.scale), s(std::sin(p.radians) / p.scale) {}

    Color sample(const Sampler& size, Pixels layer, float u, float v) const {
      const float px = (u - x) * c + (v - y) * s + size.width * .5f;
      const float py = (v - y) * c - (u - x) * s + size.height * .5f;
      if (px < 0 || py < 0 || px > size.width || py > size.height) return {};
      return size.sampleXY(layer, px, py);
    }
  };

  std::vector<Texture> assets_;
  std::array<std::vector<std::uint8_t>, 3> scraps_;
  std::vector<std::uint8_t> held_;

  static Color tint(Color base, Color paper, float strength) {
    for (int k = 0; k < 3; ++k) base[k] *= 1 + (paper[k] / 255 - 1) * strength;
    return base;
  }

  void tear(const Sampler& image, ae::MediaArchive& archive, Texture& paper) {
    const int start = image.height >= 1.01 * image.width ? 6 : 0;
    const float step = 1.f / std::max(image.width, image.height);
    for (int j = 0; j < 3; ++j) {
      Texture& edge = assets_[start + j * 2];
      Texture& matte = assets_[start + j * 2 + 1];
      archive.fetch(edge, 0);
      archive.fetch(matte, 0);
      scraps_[j].resize(held_.size());
      ae::parallelPass(image, scraps_[j], [&](float x, float y, std::size_t i) {
        const float u = .5f + (x - image.width * .5f) * step;
        const float v = .5f + (y - image.height * .5f) * step;
        Color c = tint(readColor(held_, i), paper.size.sample(paper.pixels, u, v), .95f);
        c[3] = matte.size.sample(matte.pixels, u, v)[3];
        Color rim = edge.size.sample(edge.pixels, u, v);
        for (int k = 0; k < 3; ++k) rim[k] *= 255 / (rim[3] + .0255f);
        return mixColor(c, rim, rim[3] / 255);
      });
    }
    std::vector<std::uint8_t>().swap(held_);
  }

 public:
  explicit PaperDrop(ae::MediaArchive& archive) {
    for (int j = 0; j < 12; ++j) {
      const auto& layer = assets_.emplace_back(archive.readTexture());
      ae::checkMedia(layer.frames.size() == 1 && layer.size.width == layer.size.height &&
                     layer.size.width <= (j % 2 ? 250 : 1000));
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& paper, Pixels a,
              Pixels b, Output out, double p) {
    const Stage& stage = stages[p > .98 ? 12 : int(p * (38 * 8) / 25)];
    archive.fetch(paper, 0);
    if (p < 8. / 38) {
      held_.assign(a.begin(), a.end());
      ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
        return tint(readColor(a, i), paper.size.sample(paper.pixels, x / image.width, y / image.height),
                    stage.front);
      });
      return;
    }
    // With a 3- or 5-frame window the capture camera never draws before the tear.
    if (held_.empty() && scraps_[0].empty()) held_.resize(a.size());
    if (!held_.empty()) tear(image, archive, paper);
    const Transform left(image, stage.left), mid(image, stage.middle), right(image, stage.right);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float strength = stage.back;
      auto base = tint(readColor(b, i), paper.size.sample(paper.pixels, x / image.width, y / image.height),
                       strength);
      const auto top = left.sample(image, scraps_[0], x, y);
      if (top[3] == 255) return top;
      const auto center = mid.sample(image, scraps_[1], x, y);
      if (center[3] == 255) return mixColor(center, top, top[3] / 255);
      const auto bottom = right.sample(image, scraps_[2], x, y);
      base = mixColor(base, bottom, bottom[3] / 255);
      base = mixColor(base, center, center[3] / 255);
      return mixColor(base, top, top[3] / 255);
    });
  }
};

}  // namespace qcut::transitions
