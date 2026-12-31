#pragma once
#include "ae-blend.hpp"
#include "ae-card-projection.hpp"
#include "ae-drop-shadow.hpp"
#include "ae-halftone.hpp"
#include "ae-keyframes.hpp"

namespace qcut::transitions::ae {
class ComicSheet {
  struct Quad {
    UV a, b, c, d;
    bool includeBoundary;
    bool contains(UV p) const {
      const auto side = [&](UV first, UV next) {
        const float u = (p.u - first.u) * (next.v - first.v);
        const float v = (p.v - first.v) * (next.u - first.u);
        return includeBoundary ? u >= v : u > v;
      };
      return side(a, b) && side(b, c) && side(c, d) && side(d, a);
    }
  };
  static constexpr float rim = 1.f / 96, edge = 1 - rim;
  // Coordinates start at the lower left. The lower-right matte includes its rim
  // when the border falls exactly on a pixel center.
  static constexpr std::array<Quad, 6> panels{
      {{{.519380355f, .393866022f}, {edge, .337432615f}, {edge, rim}, {.478280115f, rim}, true},
       {{rim, .463799699f}, {.504901663f, .396425152f}, {.462780945f, rim}, {rim, rim}, false},
       {{rim, edge}, {.522118783f, edge}, {.462480442f, .414571651f}, {rim, .475264827f}, false},
       {{.537824392f, edge}, {edge, edge}, {edge, .715284467f}, {.500458233f, .645734334f}, false},
       {{.766683666f, .668969099f}, {edge, .699848262f}, {edge, .349381502f}, {.748979433f, .378832881f}, false},
       {{.499686186f, .631759302f},
        {.752360042f, .667062108f},
        {.734742435f, .379779196f},
        {.47595427f, .412016042f}, false}}};
  static constexpr std::array<Color, 6> ink{{{255, 198, 44, 255},
                                             {255, 56, 75, 255},
                                             {27, 124, 255, 255},
                                             {255, 82, 245, 255},
                                             {52, 255, 71, 255},
                                             {52, 255, 71, 255}}};
  using Buffer = std::vector<std::uint8_t>;
  Buffer left_, right_, sheet_, work_, mask_, labels_, shadows_;
  size_t width_ = 0, height_ = 0;
  bool closing_ = false;

  static double phase(double frame, double start, double end) {
    // The 30 fps keys are stored as decimal seconds. Rounding them after
    // interpolation can select the other side of a Bezier bisection.
    const auto seconds = [](double key) { return std::round(key / 30 * 1e8) / 1e8; };
    const double first = seconds(start);
    return (frame / 30 - first) / (seconds(end) - first);
  }

  static float curve(double time, double start, double end, float from, float to, double v1 = 0,
                     double v2 = 1) {
    if (time <= start) return from;
    if (time >= end) return to;
    return std::lerp(from, to,
                     float(Easing{1. / 3, v1, 2. / 3, v2}.sample(phase(time, start, end))));
  }

  static float openMask(double t) {
    if (t < 4) return curve(t, 0, 4, 3, 2.32, 0, .43529412);
    if (t < 5) return curve(t, 4, 5, 2.32, 2.003, .30283911, .67449468);
    if (t < 7) return curve(t, 5, 7, 2.003, 1.43, .36015771, .69982548);
    return curve(t, 7, 10, 1.43, 1, .6, 1);
  }
  static float closeMask(double t) {
    if (t < 51) return curve(t, 50, 51, 2, 2.80222972, 0, .762551734);
    if (t < 52) return curve(t, 51, 52, 2.80222972, 2.91693778, 1.66063362, -.351130517);
    if (t < 53) return curve(t, 52, 53, 2.91693778, 3.0461525, 1.19944193, -.033105966);
    if (t < 54) return curve(t, 53, 54, 3.0461525, 3.1896800, .930083, .1839891);
    if (t < 55) return curve(t, 54, 55, 3.1896800, 3.33, .8346636, .2873432);
    return curve(t, 55, 60, 3.33, 4, .74626866, 1);
  }
  static float closeScale(double t) {
    if (t < 51) return curve(t, 50, 51, 2, 2.7978, 0, .96954124);
    if (t < 52) return curve(t, 51, 52, 2.7978, 2.91662771, .20449776, .6567658);
    if (t < 53) return curve(t, 52, 53, 2.91662771, 3.0468586, .31318019, .6012608);
    if (t < 54) return curve(t, 53, 54, 3.0468586, 3.17411042, .40807399, .53807926);
    if (t < 55) return curve(t, 54, 55, 3.17411042, 3.32774629, .3825946, .59171383);
    if (t < 56) return curve(t, 55, 56, 3.32774629, 3.44809729, .52120384, .47572511);
    return curve(t, 56, 60, 3.44809729, 4, .45730528, 1);
  }

  static Point<3> position(double t) {
    static const MotionPath<3> a({960, 960, 0}, {960, 960, 0}, {1167.99796, 431.514907, 71.334897},
                                 {1268.226384, 677.735809, 71.334897});
    static const MotionPath<3> b({1268.226384, 677.735809, 71.334897}, {1368.454808, 923.95671, 71.334897},
                                 {999.487071, 704.715518, -366.26861},
                                 {863.595225, 837.125812, -460.36381});
    static const MotionPath<3> c({863.595225, 837.125812, -460.36381},
                                 {691.951487, 1004.372012, -579.214587}, {0, 1920, 0}, {0, 1920, 0});
    if (t < 20) return a.sample(curve(t, 10, 20, 0, 1));
    if (t < 40) return b.sample(curve(t, 20, 40, 0, 1, 0, .301349));
    return c.sample(curve(t, 40, 50, 0, 1, .182303, 1));
  }
  static Point<3> rotation(double t) {
    const float a = curve(t, 10, 20, 0, 1);
    const float b = t <= 20 ? 0 : t >= 40 ? 1 :
        Easing{1. / 3, 0, .833333, .999816}.sample(phase(t, 20, 40));
    const float c = t <= 40 ? 0 : t >= 50 ? 1 :
        Easing{.166667, .000076, 2. / 3, 1}.sample(phase(t, 40, 50));
    return {-2 * (a - b) - 31.588030227 * (b - c), 26 * (a - b) - 8.954749735 * (b - c),
            a - b - 25.668666939 * (b - c)};
  }

  void layout(const Sampler& s, bool closing) {
    // The hard mattes and both short shadows stay in the paper's local space.
    if (width_ == s.width && height_ == s.height && closing_ == closing) return;
    const size_t area = s.width * s.height;
    for (auto* p : {&left_, &right_, &sheet_, &mask_}) p->resize(area * 4);
    labels_.resize(area);
    shadows_.resize(area);
    work_.resize(area * 4);
    parallelPass(s, sheet_, [&](float x, float y, size_t i) {
      // Subtract in pixel space so opposite edges agree at half-pixel ties.
      const UV p{x / s.width, (s.height - y) / s.height};
      size_t j = 0;
      while (j < panels.size() && !panels[j].contains(p)) ++j;
      labels_[i / 4] = static_cast<uint8_t>(j);
      storeColor(mask_, i, {0, 0, 0, j == (closing ? 3 : 1) ? 255.f : 0.f});
      return Color{0, 0, 0, j < panels.size() ? 255.f : 0.f};
    });
    const float distance = closing ? 2 : 3;
    DropShadow{0, 135, distance, 1}.draw(s, sheet_, left_, right_, work_);
    DropShadow{0, -45, distance, 1}.draw(s, left_, sheet_, right_, work_);
    for (size_t i = 0; i < area; ++i) shadows_[i] = sheet_[4 * i + 3];
    width_ = s.width;
    height_ = s.height;
    closing_ = closing;
  }

  void compose(const Sampler& s, Pixels a, Pixels b, double t) {
    layout(s, t >= 50);
    comicDots(s, a, left_, work_, 199, -30, 0, true, .5, true);
    comicDots(s, b, right_, work_, 199, -30, 0, true, .5, true);
    parallelPass(s, sheet_, [&](float, float, size_t i) {
      const unsigned j = labels_[i / 4];
      if (j == panels.size()) return Color{0, 0, 0, float(shadows_[i / 4])};
      const auto& layer = j == 1 || j == 2 || j == 4 ? left_ : right_;
      const float a = layer[i + 3];
      if (!layer[i]) return Color{0, 0, 0, a};
      return Color{ink[j][0] * a / 255, ink[j][1] * a / 255, ink[j][2] * a / 255, a};
    });
  }

 public:
  void draw(const Sampler& s, Pixels a, Pixels b, Output out, double time) {
    double t = time * 30;
    compose(s, a, b, t);
    auto center = position(t), rot = rotation(t);
    const float w = s.width, h = s.height;
    const CardProjection camera(std::cos(rot[2] * radians), std::sin(rot[2] * radians), rot[1] * radians,
                                rot[0] * radians, w / .72f);
    const float scale = curve(t, 10, 20, 1, 2);
    const float entry = curve(t, 0, 10, 3, 1), exit = closeScale(t);
    const float opacity = t < 10 ? curve(t, 5, 10, 1, 0) : curve(t, 50, 51, 0, 1);
    const float firstScale = openMask(t), lastScale = closeMask(t);
    const float firstOffset = std::max(0., 1 - t / 5) / 32;
    const float lastOffset = curve(t, 55, 60, 0, 1) / 1920;
    const float exitScale = curve(t, 50, 60, 2, 1);
    parallelPass(s, out, [&](float x, float y, size_t) {
      float u = x / w, v = y / h;
      UV uv{};
      if (t < 10)
        uv = {u / entry, 1 - (1 - v) / entry};
      else if (t >= 50)
        uv = {1 - (1 - u) / exit, v / exit};
      else {
        float dx = x - w * .5f, dy = y - h * .5f, px, py;
        const float d = 1 + center[2] * .72 / 1920;
        if (!camera.intersect(dx, dy, dx * d - w * (center[0] / 1920 - .5),
                              dy * d - h * (center[1] / 1920 - .5), px, py))
          return Color{};
        uv = {.5f + px / (w * scale), .5f + py / (h * scale)};
      }
      Color result = normal({255, 255, 255, 255}, texture(s, sheet_, uv));
      if (opacity <= 0) return result;
      const UV matte =
          t < 10 ? UV{(u + firstOffset) / firstScale, 1 - (1 - v + firstOffset) / firstScale}
                 : UV{1 - (1 - u + 85 * lastOffset) / lastScale, (v + 90 * lastOffset) / lastScale};
      float alpha = texture(s, mask_, matte)[3] / 255;
      const Color live =
          t < 10 ? texture(s, a, {u, v}) : texture(s, b, {1 - (1 - u) / exitScale, v / exitScale});
      return normal(result, live, alpha * opacity);
    });
  }
};
}  // namespace qcut::transitions::ae
