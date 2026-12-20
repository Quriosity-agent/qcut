#pragma once

#include "ae-directional.hpp"
#include "ae-keyframes.hpp"
#include "ae-layers.hpp"

namespace qcut::transitions::ae {

class DirectionalClip {
  Sampler image_;
  AEInputs inputs_;
  DirectionalPass pass_;
  bool horizontal_;

  static constexpr Easing linear{0.166666667, 0.166666667, 0.833333333, 0.833333333};

  static DirectionalParameters horizontal(double time) {
    static const Track<1> fade{{0, 0.4, {100}, {0}, linear}};
    static const Track<1> blur{
        {0, 0.233333, {0}, {120}, {0.33333333, 0, 0, 1.000000013}},
        {0.233333, 0.5, {120}, {0}, {0.33333333, 0, 0, 0.99999969}}};
    static const Track<1> highlight{
        {0, 0.233333, {0}, {1}, linear}, {0.233333, 0.5, {1}, {0}, linear}};
    const double light = highlight.at(time).value()[0];
    return {true, false, float(fade.at(time).value()[0] / 100), blur.at(time).value()[0],
            float(2 * light), float(1 + 3 * light)};
  }

  static DirectionalParameters flash(double time) {
    static const Track<1> blur{
        {0, 0.066667, {0}, {76.862578}, {0.341734092, 0.270714433, 0.636755308, 0.624763311}},
        {0.066667, 0.133333, {76.862578}, {0}, {0.276776197, -0.285913562, 0.593161293, 1.283023842}},
        {0.133333, 0.266667, {0}, {120}, {0.249591749, 0.222430673, 0.567271692, 0.526828877}},
        {0.266667, 0.333333, {120}, {10}, {0.30365535, -0.181109999, 0.63563647, 1.14648486}},
        {.start = 0.333333, .end = 0.4, .from = {10}, .to = {10},
         .easing = {0.289679389, 12.810560139, 0.63563647, -16.11333459}, .additive = true},
        {0.4, 0.466667, {10}, {250}, {0.289679389, 0.053377334, 0.620294697, 0.993305191}},
        {0.466667, 0.5, {250}, {50}, {0.324276537, -0.003430507, 0.657504058, 1}},
        {0.5, 0.566667, {50}, {287.329715}, {0.402598565, 0, 0.730055906, 1.022659532}},
        {0.566667, 0.6, {287.329715}, {100}, {0.363640854, 0.019335937, 0.695655172, 0.975305461}},
        {0.6, 0.666667, {100}, {0.884883}, {0.428172849, 0.131326055, 0.746814571, 0.932624462}},
        {0.666667, 0.733333, {0.884883}, {70}, {0.462030298, -0.176319702, 0.706081475, 0.986984858}},
        {0.733333, 0.933333, {70}, {0}, {0.159843406, -0.020965873, 0.363932714, 1}}};
    static const Track<1> light{
        {0, 0.066667, {0}, {3}, linear}, {0.066667, 0.133333, {3}, {0}, linear},
        {0.133333, 0.166667, {0}, {4}, linear}, {0.166667, 0.2, {4}, {0}, linear},
        {0.2, 0.233333, {0}, {0}, linear}, {0.233333, 0.266667, {0}, {5}, linear},
        {0.266667, 0.333333, {5}, {0}, linear}, {0.333333, 0.4, {0}, {0}, linear},
        {0.4, 0.466667, {0}, {8}, linear}, {0.466667, 0.5, {8}, {0}, linear},
        {0.5, 0.533333, {0}, {0}, linear}, {0.533333, 0.566667, {0}, {4}, linear},
        {0.566667, 0.666667, {4}, {0}, linear}, {0.666667, 0.733333, {0}, {3}, linear},
        {0.733333, 0.8, {3}, {0}, linear}};
    return {false, time >= 0.5, 1, blur.at(time).value()[0], float(light.at(time).value()[0]), 1};
  }

 public:
  static bool supports(std::string_view id) {
    return id == "horizontal-blur" || id == "thriller-flash";
  }

  DirectionalClip(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), horizontal_(id == "horizontal-blur") {
    if (!supports(id)) throw std::invalid_argument("Unsupported directional clip");
  }

  DirectionalParameters sample(double progress) const {
    const double tick = std::round(progress * 1'000'000) / 1'000'000;
    return horizontal_ ? horizontal(tick * (0.5 - 0.00001)) : flash(tick * (1 - 0.00001));
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    pass_.render(image_, a, b, out, sample(progress));
  }
};

}  // namespace qcut::transitions::ae
