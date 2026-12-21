#pragma once

#include "legacy-shutter.hpp"

namespace qcut::transitions {

class CornerSwing {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> tmp_, aux_;
  // The first interior exposure seeds the previous angle and scale from the current pose.
  bool first_ = true;

  using Scalar = ae::Track<1>;
  static constexpr ae::Easing ease{1. / 3, 0, 2. / 3, 1};
  static constexpr ae::Easing diagonal{.166667, .166667, .833333, .833333};

  static ae::Point<2> offset(double frame, bool incoming) {
    static const ae::Track<2> a{{2, 8, {475, 475}, {344.6116, 577}, diagonal},
                                {8, 9, {344.6116, 577}, {240.5492, 664.6966}, diagonal},
                                {9, 10, {240.5492, 664.6966}, {170.7434, 783}, diagonal},
                                {10, 11, {170.7434, 783}, {33.7167, 926.5631}, diagonal},
                                {11, 12, {33.7167, 926.5631}, {351.6054, 1557.1162}, diagonal},
                                {12, 13, {351.6054, 1557.1162}, {712.5968, 1041.379}, diagonal}};
    static const ae::Track<2> b{{13, 14, {1111.3183, -586.517}, {879.3428, -339.6974}, diagonal},
                                {14, 15, {879.3428, -339.6974}, {671.7396, -172.4662}, diagonal},
                                {15, 16, {671.7396, -172.4662}, {494.8687, 12.2652}, diagonal},
                                {16, 21, {494.8687, 12.2652}, {391.6856, 214.7934}, diagonal},
                                {21, 23, {391.6856, 214.7934}, {389, 260}, diagonal},
                                {23, 25, {389, 260}, {427, 272}, diagonal},
                                {25, 29, {427, 272}, {440, 276}, diagonal}};
    const auto p = (incoming ? b : a).at(frame).value();
    return incoming ? ae::Point<2>{(p[0] - 440) * 1.2 / 950, (p[1] - 276) / 950}
                    : ae::Point<2>{(p[0] - 475) / 950, (p[1] - 475) / 950};
  }

  void swing(Pixels src, Output out, double f, bool incoming) {
    static const Scalar sizeA{
        {0, 6, {1}, {.94}, {.3308241, .3063564, .6700681, .5807245}},
        {6, 8, {.94}, {.8996786}, {.3372787, .2125978, .6713136, .8773814}},
        {8, 12, {.8996786}, {1.46}, {.4394652, -.0235954, .8253865, .8846812}},
        {12, 13, {1.46}, {1.22}, ease}};
    static const Scalar sizeB{{19, 25, {1.1}, {1}, {.2339871, 1.4731893, .8333333, 1}}};
    static const Scalar angleA{{0, 8, {0}, {-2.1887}, {.4480873, .0127895, .7770384, .5855475}},
                               {8, 11, {-2.1887}, {-20}, {1, .2598962, .8718883, .7672155}}};
    static const Scalar angleB{{13, 24, {-10}, {0}, {.3470254, -.3898808, .5390491, 1.0269076}}};
    const float pivotX = (incoming ? 527.5f : 498.f) / 950;
    const float pivotY = (incoming ? 703.5f : 664.f) / 950;
    const auto& rotations = incoming ? angleB : angleA;
    const auto& scales = incoming ? sizeB : sizeA;
    const auto scaleFrame = incoming ? 13 + 1.8 * (f - 13) : f;
    const float scale = scales.at(scaleFrame).value()[0];
    const double lag = incoming ? 2. / 3 : -2. / 3;
    const float previous = first_ ? scale : scales.at(scaleFrame + lag).value()[0];
    const float angle = rotations.at(incoming ? f + lag : f).value()[0];
    const float before = first_ ? angle : rotations.at(incoming ? f : f + lag).value()[0];
    // The half-frame shutter spans two quarter-frame intervals along the path.
    const auto a = offset(f, incoming), b = offset(f + .25, incoming), c = offset(f + .5, incoming);
    std::array<legacy::Pose, 36> path;
    for (unsigned j = 0; j < path.size(); ++j) {
      const float r = .5f * (1 - j / 35.f);
      const auto shift = [&](int k) {
        return float(r < .25f ? std::lerp(a[k], b[k], 4 * r) : std::lerp(b[k], c[k], 4 * r - 1));
      };
      path[j] = legacy::pose(image_, pivotX + shift(0), pivotY + shift(1),
                             scale + (scale - previous) * r, angle + (angle - before) * r);
    }
    legacy::expose(image_, src, out, path, pivotX, pivotY);
    first_ = false;
  }

 public:
  CornerSwing(std::size_t w, std::size_t h) : image_(w, h), tmp_(4 * w * h), aux_(tmp_.size()) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) {
      first_ = true;
      return;
    }
    inputs_.prepare(a, b);
    const double frame = 29 * timeProgress(progress);
    const bool incoming = frame >= 12.5;
    const double f = incoming ? 13 + (frame - 12.5) * 16 / 16.5 : frame * 13 / 12.5;
    if (!incoming) {
      static const Scalar pivot{{0, 11, {.02046989}, {1}, {.3138444, .1455473, .668781, 1}}};
      static const Scalar strength{{0, 11, {-.016116}, {8}, {.3138444, .0808181, .668781, 1}},
                                   {11, 12, {8}, {25.301982}, {.1823423, 0, .5641768, .9902331}},
                                   {12, 14, {25.301982}, {9}, {.379623, -.0180587, .8411711, 1}}};
      static const Scalar quality{{0, 11, {12.026657}, {89}, {.2787905, .1609266, .6737184, 1}},
                                  {11, 12, {89}, {94}, {1. / 6, 0, 5. / 6, 1}}};
      const float center = pivot.at(f).value()[0];
      legacy::straightZoom(image_, a, tmp_, center, 1 - center, 1.4 * strength.at(f).value()[0],
                           quality.at(f).value()[0]);
      swing(tmp_, out, f, false);
    } else {
      static const Scalar direction{{19, 22, {90}, {88}, {.2099973, 0, .5649295, 5.8515004}},
                                    {22, 26, {88}, {0}, {.2914354, -.0984793, .606609, .7422056}}};
      static const Scalar softness{
          {19, 22, {0}, {2.485322}, {1. / 3, 0, 2. / 3, -.3246495}},
          {22, 26, {2.485322}, {0}, {.4849289, -2.5694434, .7717861, 1.0853458}}};
      const double phase = f < 19 ? ease.sample((f - 13) / 6) : 1;
      const auto radius = int((1 - phase) * 20);
      legacy::blur(image_, b, tmp_, int(softness.at(f).value()[0]), 1, direction.at(f).value()[0]);
      legacy::blur(image_, tmp_, aux_, radius, 4.2 * phase, 0);
      legacy::blur(image_, aux_, tmp_, radius, 4.2 * phase, 90);
      swing(tmp_, out, f, true);
    }
  }
};

}  // namespace qcut::transitions
