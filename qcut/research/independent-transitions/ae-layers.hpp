#pragma once

#include "ae-inputs.hpp"

namespace qcut::transitions::ae {

template<class Layer, std::size_t Capacity>
class LayerStack {
  std::array<Layer, Capacity> layers_{};
  std::size_t count_ = 0;

 public:
  void append(Layer layer) {
    if (count_ == Capacity) throw std::length_error("Too many AE layers");
    layers_[count_++] = layer;
  }

  std::span<const Layer> visible() const { return {layers_.data(), count_}; }
};

// Endpoint frames bypass input premultiplication and the composition clock.
inline bool copyEndpoint(const Sampler& image, Pixels a, Pixels b, Output out, double progress) {
  image.validate(a, b, out, progress);
  if (progress != 0 && progress != 1) return false;
  const auto source = progress == 0 ? a : b;
  std::copy(source.begin(), source.end(), out.begin());
  return true;
}

template<class Pixel>
void pass(const Sampler& image, Output out, Pixel pixel) {
  for (std::size_t y = 0; y < image.height; ++y) {
    for (std::size_t x = 0; x < image.width; ++x) {
      const auto i = (y * image.width + x) * 4;
      storeColor(out, i, pixel(x + 0.5f, y + 0.5f, i));
    }
  }
}

}  // namespace qcut::transitions::ae
