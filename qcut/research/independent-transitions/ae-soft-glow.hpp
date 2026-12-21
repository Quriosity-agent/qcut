#pragma once

#include "ae-gaussian.hpp"
#include "ae-inputs.hpp"

namespace qcut::transitions::ae {

inline void softGlow(const Sampler& image, Pixels source, Output out, float low, float high,
                     float radius, std::vector<std::uint8_t>& work,
                     std::vector<std::uint8_t>& scratch) {
  // A closed threshold band still screens the blurred alpha into the result.
  if (low >= high && AEInputs::opaque(source)) {
    std::copy(source.begin(), source.end(), out.begin());
    return;
  }
  auto blur = GaussianBlur::glow(image, radius);
  const auto bytes = blur.size.width * blur.size.height * 4;
  work.resize(bytes);
  scratch.resize(out.size() + bytes);
  Output mask(scratch.data(), out.size()), filtered(scratch.data() + out.size(), bytes);
  parallelPass(image, mask, [&](float, float, std::size_t i) {
    auto c = readColor(source, i);
    float sum = 0;
    for (int k = 0; k < 3; k++)
      if (c[k] > low * 255 && c[k] <= high * 255) sum += (c[k] - low * 255) / (1 - low);
    const float gain = sum / std::max(1.f, c[0] + c[1] + c[2]);
    for (int k = 0; k < 3; k++) c[k] *= gain;
    return c;
  });
  blur.filter(image, mask, out, work, filtered, radius, 1, .5f, 0, false, true);
  parallelPass(image, out, [&](float, float, std::size_t i) {
    auto base = readColor(source, i);
    for (int k = 0; k < 4; k++) base[k] += out[i + k] * (1 - base[k] / 255);
    return base;
  });
}
}  // namespace qcut::transitions::ae
