#pragma once
#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include "sequence-pipeline.hpp"

namespace qcut::transitions {

class SequenceSwitcher {
  using Texture = ae::MediaArchive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  Buffer left_, right_, scene_;

  struct Plane {
    const Sampler& s;
    Pixels pixels;

    Color fetch(float u, float v, bool clip = true) const {
      if (clip && (u < 0 || v < 0 || u > 1 || v > 1)) return {};
      return s.sampleXY(pixels, sequencePixel(u, 0, 0, s.width), sequencePixel(v, 0, 0, s.height));
    }
  };

  static Color scaled(Color src, float opacity) {
    for (auto& c : src) c *= opacity;
    return src;
  }

  static Color overlay(Color back, Color front) {
    for (int k = 0; k < 4; ++k) back[k] = front[k] + back[k] * (1 - front[3] / 255);
    return back;
  }

  static double ramp(double frame, double first, double end, ae::Easing easing) {
    if (frame < first) return 0;
    if (frame >= end) return 1;
    return easing.sample((frame - first) / (end - first));
  }

  struct Pose {
    float x, y, scale;

    Color sample(const Plane& plane, float u, float v, float anchor) const {
      return plane.fetch(.5f + (u - x) / (720 * scale), (anchor + (v - y) / scale) / 1546);
    }
  };

  static Pose pose(double frame, bool incoming) {
    const double enter = ramp(frame, 0, 18, {.350114, 0, incoming ? .139493 : .312057, 1});
    const double leave = ramp(
        frame, 20, 27,
        incoming ? ae::Easing{.36646, 0, .242754, .961422} : ae::Easing{.36646, 0, .263285, 1});
    const double shrink = ramp(frame, 0, 18, {.350114393, 2.8e-8, .312056956, .999999999});
    const double grow = ramp(frame, 20, 27,
                             incoming ? ae::Easing{.366459876, 0, .242753807, .961419773}
                                      : ae::Easing{.366459876, 0, .263285223, .999999717});
    const float scale = 1 - (incoming ? .37 : .362) * (shrink - grow);
    if (!incoming)
      return {float(226 * enter + 554 * leave), float(-23 - .497091144 * enter + 17 * leave),
              scale};
    static const auto departure = ae::MotionPath<2>({272, 618.502908856}, {286.666667, 622.085757},
                                                    {360.288227, 639.801549}, {360, 640});
    const auto pos = departure.sample(leave);
    return {float(pos[0] - 360 - 1129 * (1 - enter)),
            float(pos[1] - 640 + 13.497091144 * (1 - enter)), scale};
  }

  struct Canvas {
    bool rotate;
    float width, height;
    float span;
    Canvas(const Sampler& image, bool wide) : rotate(wide) {
      const float scale = 720.f / (rotate ? image.height : image.width);
      width = image.width * scale;
      height = image.height * scale;
      span = rotate ? width : height;
    }
    Color source(Plane input, float x, float y) const {
      const float u = .5f + (rotate ? y : x) / width, v = .5f + (rotate ? -x : y) / height;
      // The bottom edge falls on a texel boundary in a 9:16 card.
      if (rotate ? u <= 0 : v >= 1) return {};
      return input.fetch(u, v);
    }
  };

 public:
  void render(const Sampler& s, ae::MediaArchive& archive, Texture& plate,
              std::span<Texture> layers, Pixels a, Pixels b, Output out, double p) {
    const auto read = [&](Texture& t) { return Plane{t.size, archive.fetch(t, 0)}; };
    const auto bg = read(plate), maskA = read(layers[0]), topA = read(layers[1]),
               botA = read(layers[2]), mid = read(layers[3]), icon = read(layers[4]);
    const auto maskB = read(layers[5]), topB = read(layers[6]), botB = read(layers[7]);
    const float aspect = float(s.width) / s.height;
    const Canvas canvas(s, aspect > 1.05f);
    const std::size_t w = canvas.rotate ? s.height : s.width;
    const Sampler card(w, w * 1546 / 720), scene(w * 2, card.height);
    left_.resize(card.width * card.height * 4);
    right_.resize(left_.size());
    scene_.resize(2 * left_.size());
    const double frame = p * 27;
    constexpr ae::Easing linear{.166666667, .166666667, .833333333, .833333333};
    constexpr ae::Easing ease{.33333333, 0, .66666667, 1};
    const float chrome = ramp(frame, 0, 1, linear), dock = ramp(frame, 1, 6, linear);
    // The status bar briefly reverses at the start of the exit path.
    static const ae::MotionPath<2> bar({85.500061135}, {87.828382830}, {47.48844764},
                                       {46.796019587});
    const float topShift = 85.5 - bar.sample(ramp(frame, 23, 26, {.445553, 0, .606811, 1}))[0];
    const float bottomShift = -12.20394 * ramp(frame, 23, 26, {1, 0, .666667, 1});
    ae::parallelPass(card, left_, [&](float x, float y, std::size_t) {
      const float u = x / card.width, v = y / card.height;
      const float ax = u * 720, ay = v * 1546;
      auto color = overlay({0, 0, 0, 255}, canvas.source({s, a}, ax - 360, ay - 791.7f));
      color = overlay(color, scaled(botA.fetch(u, v), chrome));
      color = overlay(color, scaled(topA.fetch(u, v), chrome));
      color = overlay(color, scaled(mid.fetch(u, 1 + (ay - 1546) / (720.f * 543 / 849)), dock));
      const float ix = (ax - 94.7f) / .12f, iy = (ay - 1546 + 210.3f) / .12f;
      const float coverage = icon.fetch(.5f + ix / canvas.width, .5f + iy / canvas.width)[3];
      if (coverage > 0)
        color = overlay(color, scaled(canvas.source({s, a}, ix, iy), coverage * dock / 255));
      return scaled(color, maskA.fetch(u, v)[3] / 255);
    });
    ae::parallelPass(card, right_, [&](float x, float y, std::size_t) {
      const float u = x / card.width, v = y / card.height;
      const float ax = u * 720, ay = v * 1546;
      auto color = overlay({255, 255, 255, 255}, canvas.source({s, b}, ax - 360, ay - 773));
      constexpr float h = 1546.f * 720 / 723;
      color = overlay(color, botB.fetch(u, 1 + (ay - 1546 + bottomShift) / h));
      color = overlay(color, topB.fetch(u, (ay + topShift) / h));
      return scaled(color, maskB.fetch(u, v)[3] / 255);
    });

    const auto first = pose(frame, false), second = pose(frame, true);
    ae::parallelPass(scene, scene_, [&](float x, float y, std::size_t) {
      const float dx = x * 1440 / scene.width - 720, dy = y * 1546 / scene.height - 773;
      return overlay(second.sample({card, right_}, dx, dy, 773),
                     first.sample({card, left_}, dx, dy, 768.5f));
    });

    const double margin = std::abs(aspect - 1) < .05f ? .65 : std::min(1.f, canvas.span / 1280);
    const float scale = 1 + (margin - 1) * (ramp(frame, 0, 18, ease) - ramp(frame, 20, 24, ease));
    const float bgScale = (125.223 + 5.963 * (ramp(frame, 20, 24, ease) -
                                              ramp(frame, 0, 8, {.015092929, 0, 0, .999999984}))) /
                          119.3;
    const float bw = std::max(720.f, canvas.span * 9 / 16), bh = std::max(1280.f, canvas.span);
    ae::parallelPass(s, out, [&](float x, float y, std::size_t) {
      x = (x / s.width - .5f) * canvas.width;
      y = (y / s.height - .5f) * canvas.height;
      const float dx = canvas.rotate ? -y : x, dy = canvas.rotate ? x : y;
      const auto top =
          Plane{scene, scene_}.fetch(.5f + dx / (1440 * scale), .5f + dy / (1546 * scale));
      if (top[3] >= 255) return top;
      return overlay(bg.fetch(.5f + dx / (bw * bgScale),
                              1 - canvas.span / (2 * bh) + dy / (bh * bgScale), false),
                     top);
    });
  }
};

}  // namespace qcut::transitions
