#pragma once

#include "ae-keyframes.hpp"
#include <string_view>

namespace qcut::transitions::ae {

enum class WaveMatte { Alpha, Luma, LumaThenFade, InverseLumaUnderlay };
enum class WaveBlend { Multiply, SoftLight, Overlay };

struct WaveParams {
  WaveMatte matte;
  WaveBlend blend;
  bool hasBase;
  float black, fade, displacement, opacity, exposure, brightness, blurQuality, glowQuality;
  float prism = 0, smoothness = 1, threshold = .64f, radius = 288;

  static WaveParams evaluate(std::string_view mode, double time) {
    static const Track<1> wave{
      {0, .5, {0}, {.13}, {.529687511, 0, .751579089, .770315704}},
      {.5, .933333, {.13}, {.13}, {.300571435, .028247165, .760599748, .028090484}, false, {}, {}, true},
      {.933333, 1.5, {.13}, {0}, {.188399183, .219342863, .502563431, 1}}};
    static const Track<1> rise{
      {.266667, .833333, {0}, {.1}, {.529687511, 0, .760599748, 1.367337103}},
      {.833333, 1.5, {.1}, {0}, {.188399183, .335465555, .502563431, 1}}};
    static constexpr Easing linear{.166666667, .166666667, .833333333, .833333333};
    static const Track<1> black{{.266667, 1.366667, {255}, {0}, linear}};
    static const Track<1> fade{{.933333, 1.166667, {0}, {1}, linear}};
    static const Track<1> overlay{
      {0, .5, {0}, {1}, {.328486345, 0, .531611651, 1}},
      {.5, .933333, {1}, {1}, linear},
      {.933333, 1.5, {1}, {0}, {.446446046, 0, .593281351, 1}}};
    static const Track<1> exposure{
      {0, .666667, {0}, {.8}, {.001, 0, .32735532, 1}},
      {.666667, .8, {.8}, {.8}, linear},
      {.8, 1.5, {.8}, {0}, {.681904933, 0, .999, 1}}};
    static const Track<1> brightness{
      {0, .5, {0}, {.55}, {.19, 0, .45, 1}},
      {.5, .933333, {.55}, {.55}, linear},
      {.933333, 1.5, {.55}, {0}, {.45, 0, .69, 1}}};
    const auto at = [time](const Track<1>& track) {
      return static_cast<float>(track.at(time).value().front());
    };
    if (mode == "caustics") {
      static constexpr Easing smooth{.33333333, 0, .66666667, 1};
      static const Track<1> dissolve{{.5, .933333, {0}, {1}, smooth}};
      static const Track<1> strength{
        {0, .5, {0}, {100}, smooth},
        {.5, .933333, {100}, {100}, {.722169339, 0, .259249551, -4.650749731}, false, {}, {}, true},
        {.933333, 1.5, {100}, {0}, smooth}};
      static const Track<1> smoothness{
        {0, .5, {0}, {1}, {.33333333, 0, .607885106, .920297144}},
        {.5, .933333, {1}, {1}, linear},
        {.933333, 1.5, {1}, {0}, smooth}};
      return {WaveMatte::LumaThenFade, WaveBlend::Overlay, time < 41. / 30.,
              time < 8. / 30. ? 255.f : at(black) * (232.f / 255),
              at(dissolve), at(wave), at(overlay), at(exposure) * .5f, at(brightness) / 5.5f,
              .36f, 1, at(strength) / 100, at(smoothness), 0, 500};
    }
    const bool water = mode == "water", fire = mode == "fire";
    if (!water && !fire && mode != "smoke") throw std::invalid_argument("Unknown wave profile");
    const auto matte = fire ? WaveMatte::InverseLumaUnderlay : WaveMatte::Luma;
    return {water ? WaveMatte::Alpha : matte, water ? WaveBlend::Multiply : WaveBlend::SoftLight,
            !(fire || water) || time < 41. / 30., at(black), water ? 0.f : at(fade),
            at(water ? wave : rise), at(overlay), at(exposure), at(brightness),
            water ? .289515928f : .36f, water ? .80421091f : 1.f};
  }
};

}  // namespace qcut::transitions::ae
