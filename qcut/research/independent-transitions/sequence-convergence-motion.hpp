#pragma once
#include "ae-keyframes.hpp"

namespace qcut::transitions {

struct ConvergenceMotion {
  struct Band {
    float x, y, scale, warp, alpha, bloom;
  };

  static float ease(float t, float a, float b) {
    const float f = std::clamp((t - a) / (b - a), 0.f, 1.f);
    return f * f * (3 - 2 * f);
  }
  // Each channel has an independent key interval before compositing.
  static float key(float t, float start, float end, float first, float last) {
    if (t <= start) return 0;
    if (t >= end) return 1;
    return ae::Easing{first, 0, last, 1}.sample((t - start) / (end - start));
  }

  static double curveValue(double tick, double start, double end, ae::Easing curve,
                           double from, double to) {
    if (tick < start) return from;
    if (tick >= end) return to;
    return std::lerp(from, to, curve.sample((tick - start) / (end - start)));
  }

  static float ramp(double tick, double start, double end, ae::Easing curve,
                    double from = 0, double to = 1) {
    return curveValue(tick, start, end, curve, from, to);
  }

  static float offset(double tick, double start, double end, ae::Easing curve, double from,
                      double to) {
    // The script normalizes in design space before writing a float uniform.
    // Rounding the interpolated pixels first shifts bilinear subtexel ties.
    return curveValue(tick, start, end, curve, from, to) / 1080. * 1.2;
  }

  static constexpr ae::Easing smooth{.33333333, 0, .66666667, 1};

  static std::array<Band, 4> incoming(double t) {
    const float fade = 1 - ramp(t, 57, 60, smooth);
    const float bright = fade * ramp(t, 0, 7, {.001, 0, .5, 1});
    return {{
        {t < 38 ? offset(t, 0, 38, {.325309057, .410066786, .605284606, .80514977}, -1200, -66)
                : offset(t, 38, 58, {.25467655, .928544468, .429036424, 1}, -66, 0),
         t < 39 ? offset(t, 0, 39, {.256066599, .881861255, .597548286, .915904897}, -750, -58.694009)
                : offset(t, 39, 58, {.325066552, .353645377, .434999229, 1}, -58.694009, 0),
         ramp(t, 0, 58, {.12, .473666667, .64, 1}, .5, 1),
         ramp(t, 0, 58, {.600703643, 0, .826210959, 1}, .5, 0), fade * ramp(t, 0, 23, smooth), 0},
        {offset(t, 0, 58, {.27, .84, .578009586, 1}, -1500, 0),
         offset(t, 0, 58, {.27, .842449222, .578009586, 1}, -1500, 0),
         ramp(t, 0, 58, {.12, .473666667, .567727699, 1}, .5, 1),
         ramp(t, 0, 58, {.243858816, 0, .707143886, 1}, .4, 0),
         fade * ramp(t, 0, 13, {.001, 0, .58, 1}), ramp(t, 0, 55, smooth, .4, 0)},
        {t < 39 ? offset(t, 0, 39, {.256733053, .702772373, .594614603, .916841683}, -2000, -121.480463)
                : offset(t, 39, 60, {.278250871, .391442163, .697647278, 1}, -121.480463, 0),
         t < 38 ? offset(t, 0, 38, {.284224251, .467328639, .617554835, .887790793}, -2700, -121.51367)
                : offset(t, 38, 60, {.283082052, .945072446, .637199537, 1}, -121.51367, 0),
         ramp(t, 0, 60, {.12, .49, .64, 1}, .5, 1),
         ramp(t, 0, 60, {.33333333, 0, .810184879, 1}, .3, 0), bright,
         ramp(t, 10, 58, {.612112747, 0, .667184038, 1}, 1.2, 0)},
        {offset(t, 0, 60, {.1, .62, .41, 1}, -1500, -300),
         offset(t, 0, 60, {.1, .621807759, .41, 1}, -100, 450),
         1.15f, 0, bright, ramp(t, 0, 60, {.778935255, 0, .819836788, 1}, 1.2, 0)},
    }};
  }

  static std::array<Band, 4> outgoing(double t) {
    // Layer clocks span 60 ticks, the dark layer starts at 2, and the composite spans 89.
    const double d = 2 + t * (58. / 60), mix = t * (89. / 60);
    const float fade = ramp(mix, 0, 3, smooth);
    const float bright = fade * (1 - ramp(mix, 54, 59, {.85, 0, .999, 1}));
    return {{
        {d < 22 ? offset(d, 2, 22, {.469513312, 0, .770472199, .552508337}, 0, 240.153846)
                : offset(d, 22, 60, {.243889981, .182209664, .666052536, .92242408}, 240.153846, 1500),
         d < 21 ? offset(d, 2, 21, {.45815681, 0, .714335381, 1}, 0, 185.161823)
                : offset(d, 21, 60, {.176054199, .000450534, .641909689, .826339584}, 185.161823, 1000),
         d < 7 ? ramp(d, 2, 7, {.270625429, 0, .543358011, 1}, 1, 1.02)
               : ramp(d, 7, 52, {.591979176, 0, .992857143, 1}, 1.02, .5),
         ramp(d, 2, 60, {.146322727, 0, .355326257, 1}, 0, .5),
         fade * (1 - ramp(mix, 40, 59, smooth)), 0},
        {offset(t, 2, 60, {.260853039, 0, .667938, .24248869}, 0, 1500),
         offset(t, 2, 60, {.260853039, 0, .651338887, .146680627}, 0, 1500),
         t < 5 ? ramp(t, 0, 5, {.315114574, 0, .495391531, 1}, 1, 1.04)
               : ramp(t, 5, 54, {.6521444, 0, .993617021, 1}, 1.04, .5),
         ramp(t, 2, 60, {.233782156, 0, .646250033, 1}, 0, .4),
         fade * (1 - ramp(mix, 48, 59, {.42, 0, .999, 1})),
         ramp(t, 5, 60, {.202014978, 0, .500197269, 1}, 0, .4)},
        {t < 21 ? offset(t, 0, 21, {.242689494, 0, .721749129, .808525783}, 0, 249.658887)
                : offset(t, 21, 60, {.228281108, .058115264, .702481231, .330176495}, 249.658887, 2000),
         t < 22 ? offset(t, 0, 22, {.305872283, 0, .716917948, .481015929}, 0, 221.216498)
                : offset(t, 22, 60, {.245428893, .074917825, .735399354, .57209999}, 221.216498, 2700),
         t < 4 ? ramp(t, 0, 4, {.290784197, 0, .460508509, 1}, 1, 1.07)
               : ramp(t, 4, 55, {.615018658, 0, .993877551, 1}, 1.07, .5),
         ramp(t, 0, 60, {.107949691, 0, .50893168, 1}, 0, .3), bright,
         ramp(t, 2, 50, {.31844476, 0, .394401817, 1}, 0, 1.2)},
        {offset(t, 0, 60, {.428801861, 0, .691951656, 1}, -300, 1500),
         offset(t, 0, 60, {.235491242, 0, .771920347, .372895311}, 450, 1000),
         1.15f, 0, bright, ramp(t, 2, 50, {.089712234, 0, .265809564, 1}, 0, 1.2)},
    }};
  }

  static std::array<Band, 4> motion(bool entering, double t) {
    return entering ? incoming(t) : outgoing(t);
  }
};
}  // namespace qcut::transitions
