#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "axis-motion.hpp"
#include "render-graph.hpp"
#include <functional>
#include <numbers>
#include <string>
#include <utility>

namespace qcut::transitions::channel {

// Stable Metal dispatch indices.
enum class Filter : unsigned {
  soften = 0, dissolve = 1, radial = 2, twist = 3, splitRed = 4,
  zoom = 5, wipe = 6, crop = 7, overlay = 8
};
struct Pass {
  Filter filter;
  float x, y = 0, z = 0, w = 0;

  void validate(bool paired) const {
    const bool binary = filter == Filter::wipe || filter == Filter::dissolve ||
                        filter == Filter::overlay;
    if (filter > Filter::overlay || paired != binary ||
        !std::isfinite(x) || !std::isfinite(y) || !std::isfinite(z) || !std::isfinite(w) ||
        (filter == Filter::twist && y <= 0)) {
      throw std::invalid_argument("Invalid channel graph stage");
    }
  }
};

using Graph = RenderGraph<Pass, 10, 3>;
using Plan = Graph::Plan;

inline Plan directional(const Sampler& image, float time, bool diagonal) {
  const auto unit = [](float t) { return std::clamp(t, 0.f, 1.f); };
  const double t = diagonal ? 34. * time : time;
  const float a = unit(diagonal ? (t - 10) / 6 : (t - .3) * 5);
  const float b = unit(diagonal ? (22 - t) / 6 : (.7 - t) * 5);
  float mix = unit(diagonal ? (t - 14.5f) / 3 : (t - .45) * 10);
  if (diagonal) {
    const float u = std::min(mix, 1 - mix);
    const float tail = 4 * u * u * u;
    mix = mix < .5f ? tail : 1 - tail;
  }
  Graph graph;
  const float radius = 22 * std::hypot(double(image.width), double(image.height)) /
                       std::hypot(1280., 720.);
  const auto cascade = [&](Graph::Image source, float strength) {
    if (!strength) return source;
    float dy = radius * strength * (diagonal ? std::numbers::sqrt2_v<float> * .5f : 1);
    for (int i = 0; i < 4; ++i) {
      const float dx = diagonal ? -dy : 0;
      source = graph.add({Filter::soften, dx, dy}, source);
      dy *= .5f;
    }
    return source;
  };
  const auto first = cascade(Graph::a, mix < 1 ? a : 0);
  const auto second = cascade(Graph::b, mix > 0 ? b : 0);
  const auto blend = graph.add({Filter::dissolve, mix, diagonal ? 1 + .7f * a : 1,
                                diagonal ? 1 + .7f * b : 1}, first, second);
  return graph.compile(blend);
}

inline Plan radial(const Sampler& image, float time, bool clockwise) {
  Graph graph;
  const float phase = 2 * std::min(time, 1 - time);
  const float amount = phase * phase * phase;
  const bool second = time > .5f;
  const float radius = std::hypot(float(image.width), float(image.height)) *
                       (.5f + .275f * amount);
  const auto smear = graph.add({Filter::radial, (second ? -.2f : .4f) * amount}, Graph::a);
  const auto swirl = graph.add({Filter::twist, amount * std::numbers::pi_v<float> * .5f,
                                radius, clockwise == second ? -1.f : 0.f,
                                second ? 1 - .5f * std::pow(amount, .8f) : 1}, smear);
  return graph.compile(graph.add({Filter::splitRed, 16 * amount}, swirl));
}

inline Plan zoom(const Sampler& image, float time) {
  Graph graph;
  const float t = quinticProgress(time);
  const float scale = t < .5f - 1e-6f ? 1 + t : t;
  const float distance = 10 * std::min(t, 1 - t) / image.width;
  const auto source = t > .5f ? Graph::b : Graph::a;
  return graph.compile(graph.add({Filter::zoom, scale, distance}, source));
}

inline Plan foreground(const Sampler& image, float time, bool leftward) {
  const float length = leftward ? 2.9f : 3.78f;
  const float centerX = (leftward ? 92.f : 633.5f) / 834;
  const float height = (leftward ? 63.f : 144.f) / 470;
  const float centerY = leftward ? 266.5f / 470 : 1.15f - 271.f / 470;
  const bool portrait = image.width * 8 < image.height * 7;
  const float width = length * (leftward ? 82.f : (portrait ? 1.3f * 99 : 99.f)) / 834;
  const float edge = .5f + (time - .5f) * (1 + length) * (leftward ? -1 : 1);
  Graph graph;
  const auto bg = graph.add({Filter::wipe, edge, float(leftward)}, Graph::a, Graph::b);
  auto fg = graph.add({Filter::crop, centerX, centerY, width, height}, Graph::a);
  fg = graph.add({Filter::soften, 0, 20, 1}, fg);
  for (float radius : {10.f, 4.f, 1.5f}) {
    fg = graph.add({Filter::soften, radius, 0, 1}, fg);
    fg = graph.add({Filter::soften, 0, radius, 1}, fg);
  }
  const float scale = height / width / (leftward ? 1.f : 1.05f);
  return graph.compile(graph.add({Filter::overlay, edge, float(leftward), scale, length}, fg, bg));
}

#ifdef QCUT_METAL_CHANNEL_BLUR
bool renderMetal(const Sampler& image, Pixels a, Pixels b, Output out, const Plan& plan);
#endif

}  // namespace qcut::transitions::channel

namespace qcut::transitions {
class ChannelBlur {
  using Pass = channel::Pass;
  using Filter = channel::Filter;
  Sampler image_;
  std::string id_;
  AEInputs inputs_;
  float previous_ = 0;
  std::array<std::vector<std::uint8_t>, channel::Graph::surfaces> scratch_;

  Color soften(Pixels src, float x, float y, const Pass& p) const {
    constexpr float distance[] = {1.407333f, 3.294215f, 5.351806f, 7.302940f};
    constexpr float weight[] = {.233308f, .135928f, .051383f, .012595f};
    const bool crop = p.filter == Filter::crop;
    const float u = x / image_.width, v = y / image_.height;
    auto sample = [&](float d) {
      if (crop) {
        return ae::texture(image_, src, {p.x + (u - .5f) * p.z + 20 * d / image_.width,
                                         p.y + (v - .5f) * p.w});
      }
      auto wrap = [&](float c) {
        if (p.z) return c;
        const float u = ae::mirror(c);
        return u == 1 ? 0.f : u;
      };
      return ae::texture(image_, src, {wrap((x + p.x * d) / image_.width),
                                       wrap((y + p.y * d) / image_.height)});
    };
    Color sum = sample(0);
    for (auto& c : sum) c *= .133571f;
    for (unsigned j = 0; j < 4; ++j) {
      const auto lo = sample(-distance[j]), hi = sample(distance[j]);
      for (unsigned c = 0; c < 4; ++c) sum[c] += (lo[c] + hi[c]) * weight[j];
    }
    return sum;
  }

  Color radial(Pixels src, float x, float y, const Pass& p, std::size_t i) const {
    const float coordinate = std::fma(image_.height - y, 78.233f, x * 12.9898f);
    const float seed = std::sin(coordinate + 75.8591f) * 43758.546875f;
    const float phase = seed - std::floor(seed);
    const float u = x / image_.width, v = y / image_.height;
    Color sum{};
    float norm = 0;
    for (int j = 0; j <= 40; ++j) {
      const float t = (j + phase) / 40;
      const auto tap = ae::texture(image_, src, {u + (u - .5f) * p.x * t,
                                               v + (v - .5f) * p.x * t});
      const float weight = t * (1 - t);
      norm += weight;
      for (unsigned c = 0; c < 3; ++c) sum[c] += weight * tap[c];
    }
    for (unsigned c = 0; c < 3; ++c) sum[c] /= norm;
    sum[3] = src[i + 3];
    return sum;
  }

  Color twist(Pixels src, float x, float y, const Pass& p) const {
    const float dx = x - image_.width * .5f, dy = y - image_.height * .5f;
    const float angle = (std::hypot(dx, dy) / p.y + p.z) * p.x;
    const float c = std::cos(angle) * p.w, s = std::sin(angle) * p.w;
    return ae::texture(image_, src, {.5f + (dx * c + dy * s) / image_.width,
                                     .5f + (dy * c - dx * s) / image_.height});
  }

  Color zoom(Pixels src, float x, float y, const Pass& p) const {
    const float dx = (x / image_.width - .5f) * p.x, dy = (y / image_.height - .5f) * p.x;
    Color sum{};
    for (int j = -10; j <= 10; ++j) {
      auto fold = [&](float d) { return 1 - std::abs(1 - std::abs(.5f + d * (1 + j * p.y))); };
      auto tap = ae::texture(image_, src, {fold(dx), fold(dy)});
      for (unsigned c = 0; c < 3; ++c) sum[c] += tap[c];
    }
    for (unsigned c = 0; c < 3; ++c) sum[c] /= 21;
    sum[3] = 255;
    return sum;
  }

  static Color expose(Color value, float gain) {
    for (unsigned c = 0; c < 3; ++c) value[c] = std::min(value[3], gain * value[c]);
    return value;
  }

  Color overlay(Pixels fg, Color bg, float x, float y, const Pass& p) const {
    const float u = .5f + (x / image_.width - p.x) * p.z;
    const float v = .5f + (y / image_.height - .5f) / (p.y ? 1.f : 1.05f);
    if (u <= 0 || u >= 1) return bg;
    const float left = .2f * (1 - v), right = .1f * (p.y ? v : 1 - v);
    const float mask = smoothStep(0, p.y ? .9f : 1.1f, u * p.w - left) *
                       smoothStep(0, p.y ? .7f : 1.38f, (1 - u) * p.w - right);
    const auto color = ae::texture(image_, fg, {u, v});
    const float opacity = mask * color[3] / 255;
    for (unsigned k = 0; k < 3; ++k) bg[k] += color[k] * mask - bg[k] * opacity;
    // The overlay uses premultiplied RGB and a separate source-alpha blend for A.
    bg[3] += (opacity * 255 - bg[3]) * opacity;
    return bg;
  }

  void renderCPU(Pixels a, Pixels b, Output out, const channel::Plan& plan) {
    std::array<Pixels, channel::Graph::surfaces> source{a, b};
    const auto overlaps = [out](Pixels input) {
      std::less<const std::uint8_t*> before;
      return before(out.data(), input.data() + input.size()) &&
             before(input.data(), out.data() + out.size());
    };
    const bool direct = !overlaps(a) && !overlaps(b);
    for (const auto& step : plan.steps()) {
      const auto& p = step.op;
      Output target = out;
      if (!direct || step.output != plan.output()) {
        auto& tmp = scratch_[step.output];
        tmp.resize(out.size());
        target = tmp;
      }
      const auto src = source[step.input];
      const auto other = source[step.other];
      ae::parallelPass(image_, target, [&](float x, float y, std::size_t i) -> Color {
        switch (p.filter) {
          case Filter::wipe: {
            const bool incoming = p.y ? x / image_.width >= p.x : x / image_.width <= p.x;
            auto color = readColor(incoming ? other : src, i);
            const float remain = 1 - color[3] / 255;
            for (unsigned k = 0; k < 4; ++k) color[k] += src[i + k] * remain;
            return color;
          }
          case Filter::overlay:
            return overlay(src, readColor(other, i), x, y, p);
          case Filter::crop:
          case Filter::soften: return soften(src, x, y, p);
          case Filter::radial: return radial(src, x, y, p, i);
          case Filter::twist: return twist(src, x, y, p);
          case Filter::zoom: return zoom(src, x, y, p);
          case Filter::dissolve:
            return mixColor(expose(readColor(src, i), p.y),
                            expose(readColor(other, i), p.z), p.x);
          case Filter::splitRed: {
            auto value = readColor(src, i);
            value[0] = ae::texture(image_, src, {(x + p.x) / image_.width, y / image_.height})[0];
            return value;
          }
        }
        throw std::logic_error("Invalid channel blur stage");
      });
      source[step.output] = target;
    }
    if (!direct) {
      const auto result = source[plan.output()];
      std::copy(result.begin(), result.end(), out.begin());
    }
  }

  channel::Plan buildPlan(float t) {
    if (id_ == "zoom-back") return channel::zoom(image_, t);
    if (id_.starts_with("abstract-")) {
      return channel::foreground(image_, t, id_ == "abstract-foreground");
    }
    if (id_.starts_with("chroma-")) {
      // The chromatic variants only sample A and apply the preceding seek position.
      return channel::radial(image_, std::exchange(previous_, t), id_ == "chroma-cw");
    }
    return channel::directional(image_, t, id_ == "diagonal-blur");
  }

 public:
  static bool supports(std::string_view id) {
    return id == "vertical-blur" || id == "diagonal-blur" || id == "zoom-back" ||
           id == "chroma-ccw" || id == "chroma-cw" ||
           id == "abstract-foreground" || id == "abstract-foreground-ii";
  }

  ChannelBlur(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), id_(id) {
    if (!supports(id)) throw std::invalid_argument("Unknown channel blur");
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) {
      previous_ = 0;
      return;
    }
    inputs_.prepare(a, b);
    const float t = timeProgress(progress);
    const auto plan = buildPlan(t);
#ifdef QCUT_METAL_CHANNEL_BLUR
    if (channel::renderMetal(image_, a, b, out, plan)) return;
#endif
    renderCPU(a, b, out, plan);
  }
};
}  // namespace qcut::transitions
