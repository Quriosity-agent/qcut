#pragma once

#include <numbers>
#include <string_view>

#include "ae-keyframes.hpp"
#include "ae-window.hpp"
#include "ae-window-projection.hpp"

namespace qcut::transitions {

class WindowEffect {
  Sampler image_;
  AEInputs inputs_;
  std::vector<std::uint8_t> scratch_;
#ifdef QCUT_METAL_AE_WINDOW
  ae::PanelRenderer renderer_;
#endif
  enum Mode { Invalid, Slide, Surround, Flash };
  Mode mode_;

  static constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};
  // Projected quad bounds are slightly inset in the reference rasterizer.
  static constexpr float projectedExtent = .999995f;

  static int frameIndex(double seconds) { return int((seconds + .5e-6) * 30); }
  static double frameTime(int i) { return std::round(i * 1e6 / 30) / 1e6; }

  static Mode lookup(std::string_view id) {
    if (id == "window-slide") return Slide;
    if (id == "window-surround") return Surround;
    if (id == "window-flash") return Flash;
    return Invalid;
  }

  void slide(Pixels a, Pixels b, Output out, double time) {
    using ae::Easing;
    const auto pulse = [&](double high, double low) {
      if (time >= 1.983333) return 0.;
      if (time < 1) return Easing{.33333333, 0, 0, high}.sample(time);
      return 1 - Easing{1, low, .66666667, 1}.sample((time - 1) / .983333);
    };
    const double depth = 500 * pulse(.999999454, -.000000537);
    const float scale = 1500 / (1500 / projectedExtent + depth);
    const float radius = 50 * pulse(1.000000885, -.000000163);
    const Easing travel{.796640144, -.000000363, .199823154, 1.000000242};
    const double t = time < .5 ? 0 : time >= 1.5 ? 1 : travel.sample(time - .5);
    ae::WindowPose pose{.5f, float(.5 + 3 * (t - 1) * scale), scale, scale, 0, radius};
    ae::renderWindow(image_, b, out, pose, scratch_);
    pose.cy = .5 + 3 * t * scale;
    ae::renderWindow(image_, a, out, pose, scratch_);
  }

  static double ramp(double t, double begin, double end, ae::Easing easing) {
    if (t < begin) return 0;
    if (t >= end) return 1;
    return easing.sample((t - begin) / (end - begin));
  }

  void flash(Pixels a, Pixels b, Output out, double t) {
    using ae::Point;
    struct Layout {
      Point<2> position, end, outgoing, incoming;
    };
    static constexpr Layout wide{{.17578125, .1944444444},
                                 {-.1796875, .1944444444},
                                 {.116536456, .1944444444},
                                 {-.120442706, .1944444444}};
    static constexpr Layout tall{{.2083333333, .18203125},
                                 {-.1666666667, .18203125},
                                 {.1458333333, .18203125},
                                 {-.1041666667, .18203125}};
    static constexpr Layout square{{.18359375, .18359375},
                                   {-.19921875, .1875},
                                   {.11979166865, .18424479165},
                                   {-.13541666865, .1868489583}};
    static constexpr Layout portrait{{.1927083333, .1796875},
                                     {-.171875, .1796875},
                                     {.1319444438, .1796875},
                                     {-.1111111104, .1796875}};
    static constexpr Layout landscape{
        {.1796875, .190625}, {-.1640625, .20625}, {.1223958313, .1932291666}, {-.1225190401, .20625}};
    const double aspect = double(image_.width) / image_.height;
    // Choose the nearest of 9:16, 3:4, 1:1, 4:3 and 16:9.
    const auto& layout = aspect < 21. / 32  ? tall
                         : aspect < 7. / 8  ? portrait
                         : aspect < 7. / 6  ? square
                         : aspect < 14. / 9 ? landscape
                                            : wide;
    const double shrink = ramp(t, .48, .88, {.6, 0, .3, 1});
    const double depart = ramp(t, 1.2, 1.6, {1, 0, .999, 1});
    const auto end =
        ae::MotionPath<2>(layout.position, layout.outgoing, layout.incoming, layout.end).sample(depart);
    const float x = std::lerp(.5, end[0], shrink), y = std::lerp(.5, end[1], shrink);
    const float scale = 1 - .7 * shrink;
    const float rounding = ramp(t, .44, .6, linear);
    std::copy(b.begin(), b.end(), out.begin());
    ae::renderWindow(image_, a, out, {x, 1 - y, scale, scale, 0, 40 * rounding, 5 * rounding, 1, true},
                     scratch_);
    constexpr ae::Easing curve{.33333333, 0, .66666667, 1};
    const float opacity = ramp(t, .28, .56, curve) - ramp(t, .56, .84, curve);
    if (opacity > 0)
      ae::parallelPass(image_, out, [&](float, float, std::size_t i) {
        return ae::normal(readColor(out, i), {255, 255, 255, 255}, opacity);
      });
  }

  static ae::Point<2> orbit(double time, int steps) {
    // All five panels follow multiples of the same 72-degree sweep.
    struct Knot {
      double phase, outgoing, incoming;
    };
    static constexpr Knot keys[] = {{0.000000, 0.166667, 0.621233},
                                    {0.061192, 0.106839, 0.804502},
                                    {0.278132, 0.145246, 0.809804},
                                    {0.570126, 0.148318, 0.813091},
                                    {0.944567, 0.15038, 0.815284},
                                    {1.409962, 0.151831, 0.816813},
                                    {1.976156, 0.152879, 0.817902},
                                    {2.654596, 0.153647, 0.818685},
                                    {3.458666, 0.154208, 0.819244},
                                    {4.404075, 0.154615, 0.819637},
                                    {5.509324, 0.154903, 0.819908},
                                    {6.796231, 0.155104, 0.820103},
                                    {8.290455, 0.155249, 0.820272},
                                    {10.021909, 0.155375, 0.820488},
                                    {12.024746, 0.155537, 0.82086},
                                    {14.336308, 0.155818, 0.821551},
                                    {16.993852, 0.156344, 0.822774},
                                    {20.027152, 0.157295, 0.824753},
                                    {23.444803, 0.158888, 0.827583},
                                    {27.214355, 0.161288, 0.83106},
                                    {31.244032, 0.164454, 0.834658},
                                    {35.383640, 0.168013, 0.837786},
                                    {39.457425, 0.171371, 0.840104},
                                    {43.313519, 0.174037, 0.841604},
                                    {46.856278, 0.175848, 0.842463},
                                    {50.047436, 0.17692, 0.842898},
                                    {52.888973, 0.177471, 0.84308},
                                    {55.404386, 0.177704, 0.843128},
                                    {57.625612, 0.177766, 0.843117},
                                    {59.585773, 0.177752, 0.843094},
                                    {61.315794, 0.177723, 0.843087},
                                    {62.843176, 0.177713, 0.843113},
                                    {64.191790, 0.177747, 0.843186},
                                    {65.382133, 0.177841, 0.843317},
                                    {66.431738, 0.178009, 0.843516},
                                    {67.355599, 0.178266, 0.843796},
                                    {68.166578, 0.178631, 0.844173},
                                    {68.875741, 0.179128, 0.844672},
                                    {69.492655, 0.179791, 0.845324},
                                    {70.025629, 0.180673, 0.846178},
                                    {70.481914, 0.181852, 0.84731},
                                    {70.867867, 0.183459, 0.84884},
                                    {71.189089, 0.185719, 0.850982},
                                    {71.450537, 0.189057, 0.854135},
                                    {71.656614, 0.194387, 0.859157},
                                    {71.811252, 0.204086, 0.868281},
                                    {71.917970, 0.226855, 0.88968},
                                    {71.979934, 0.340665, 0.916667},
                                    {72, 0, 0}};
    auto point = [&](int index) {
      const double radians = keys[std::clamp(index, 0, 48)].phase * std::numbers::pi / 180 * steps;
      return ae::Point<2>{600 * std::sin(radians), 600 * (1 - std::cos(radians))};
    };
    auto tick = [](int i) { return frameTime(i + 2); };
    const int i = std::clamp(frameIndex(time) - 2, 0, 48);
    if (i == 48 || time < tick(0)) return point(i);
    const auto a = point(i), d = point(i + 1);
    // Reordering the fifth panel splits its path at two depth crossings.
    const bool starts = steps == 5 && (i == 21 || i == 33);
    const bool ends = steps == 5 && (i == 20 || i == 32);
    const auto before = starts ? a : point(i - 1), after = ends ? d : point(i + 2);
    ae::Point<2> b{}, c{};
    for (int k = 0; k < 2; ++k) {
      b[k] = a[k] + (d[k] - before[k]) / 6;
      c[k] = d[k] - (after[k] - a[k]) / 6;
    }
    const ae::Easing e{.166667, starts ? .166667 : keys[i].outgoing, .833333,
                       ends || (i == 47 && steps == 5) ? .833333 : keys[i].incoming};
    return ae::MotionPath<2>(a, b, c, d).sample(ramp(time, tick(i), tick(i + 1), e));
  }

  static double panelScale(double time, int steps) {
    if (steps == 5) return .5 + .5 * ramp(time, 1.666667, 2, {.6, 0, .3, 1});
    if (time >= .333333)
      return steps == 1
                 ? .505 - .005 * ramp(time, .333333, .633333, {.166666667, .6, .833333333, .833333333})
                 : .5;
    constexpr double start[] = {0, 1, .99831138229, .99697511175, .99469903581};
    constexpr double top[] = {1, .98528233308, .95, .895, .826, .752, .68, .61, .555, .52, .505};
    constexpr double out[] = {.166666667, .118094987, .136791414, .149758454, .161036036,
                              .168981481, .169047619, .189393939, .214285714, .277777778};
    constexpr double in[] = {.716893534, .786762181, .812121212, .827294686, .835585586,
                             .835648148, .851190476, .863636364, .880952381, .977777778};
    const int i = std::clamp(frameIndex(time), 0, 9);
    auto f = [&](int k) {
      const double t = k / 10.;
      return steps == 1 ? top[k] : std::lerp(start[steps], .5, t * t * (3 - 2 * t));
    };
    const double left = f(i), right = f(i + 1);
    const double y1 = i == 0 ? 1. / 6 : (f(i + 1) - f(i - 1)) / (right - left) / 12.;
    const double y2 = i == 9 ? 11. / 12 : 1 - (f(i + 2) - f(i)) / (right - left) / 12.;
    const ae::Easing e{linear.x1, steps == 1 ? out[i] : y1, linear.x2, steps == 1 ? in[i] : y2};
    return std::lerp(left, right, ramp(time, frameTime(i), frameTime(i + 1), e));
  }

  void surround(Pixels a, Pixels b, Output out, double t) {
    const float shrink = ramp(t, 0, .333333, linear);
    const float grow = ramp(t, 1.666667, 2, linear);
    ae::LayerStack<ae::OrbitPanel, 5> panels;
    auto layer = [&](int n, bool second, float radius, float fade, bool inner) {
      // Round the percentage before converting to camera units.
      panels.append({orbit(t, n), float(100 * panelScale(t, n)) / 100.f, radius, fade, inner, second});
    };
    if (t < 23. / 30) layer(5, true, 10, 0, false);
    layer(3, false, 10, 0, false);
    layer(4, false, 10, 2 * ramp(t, .733333, .8, linear), true);
    layer(2, true, 10, 0, false);
    if (t >= 23. / 30 && t < 35. / 30) layer(5, true, 10, 0, false);
    layer(1, false, 10 * shrink, 2 * shrink, true);
    if (t >= 35. / 30) layer(5, true, 10 * (1 - grow), 0, false);
#ifdef QCUT_METAL_AE_WINDOW
    if (renderer_.render(image_, a, b, out, panels.visible())) return;
#endif
    for (const auto& panel : panels.visible()) {
      const float projection = 1 / (1 + panel.position[1] * .72 / 1280);
      const float scale = panel.scale * projection * projectedExtent;
      const float x = .5 + panel.position[0] * projection / 1280;
      ae::renderWindow(image_, panel.second ? b : a, out,
                       {x, .5f, scale, scale, 0, panel.radius, panel.feather, 1, panel.inner}, scratch_);
    }
  }

 public:
  static bool supports(std::string_view id) { return lookup(id) != Invalid; }
  WindowEffect(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), mode_(lookup(id)) {
    if (mode_ == Invalid) throw std::invalid_argument("Unsupported window effect");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    if (mode_ != Flash) std::fill(out.begin(), out.end(), 0);
    const auto time = std::round(progress * 1e6) / 1e6;
    if (mode_ == Slide) slide(a, b, out, time * 2);
    if (mode_ == Surround) surround(a, b, out, time * 2);
    if (mode_ == Flash) flash(a, b, out, time * 1.68);
  }
};
}  // namespace qcut::transitions
