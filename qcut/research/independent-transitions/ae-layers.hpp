#pragma once

#include "ae-inputs.hpp"
#if defined(__APPLE__)
#include <dispatch/dispatch.h>
#endif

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
void passRows(const Sampler& image, Output out, Pixel& pixel,
              std::size_t begin, std::size_t end) {
  for (std::size_t y = begin; y < end; ++y) {
    for (std::size_t x = 0; x < image.width; ++x) {
      const auto i = (y * image.width + x) * 4;
      storeColor(out, i, pixel(x + 0.5f, y + 0.5f, i));
    }
  }
}

template<class Pixel>
void pass(const Sampler& image, Output out, Pixel pixel) {
  passRows(image, out, pixel, 0, image.height);
}

// Each worker owns its output rows and must not read other workers' output.
template<std::size_t tilePixels, class Draw>
void parallelRows(const Sampler& image, Draw draw) {
#if defined(__APPLE__)
  const auto rows = std::max<std::size_t>(1, tilePixels / image.width);
  if (image.height >= 2 * rows) {
    auto tile = [&](std::size_t i) {
      draw(i * rows, std::min(image.height, (i + 1) * rows));
    };
    dispatch_apply_f((image.height + rows - 1) / rows, DISPATCH_APPLY_AUTO, &tile,
                     [](void* context, std::size_t i) { (*static_cast<decltype(tile)*>(context))(i); });
    return;
  }
#endif
  draw(0, image.height);
}

template<class Pixel>
void parallelPass(const Sampler& image, Output out, Pixel pixel) {
  parallelRows<16384>(image, [&](std::size_t begin, std::size_t end) {
    passRows(image, out, pixel, begin, end);
  });
}

}  // namespace qcut::transitions::ae
