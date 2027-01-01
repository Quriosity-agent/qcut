#pragma once

#include "ae-inputs.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"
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

inline float plateCoordinate(float coordinate, float extent) {
  return std::nearbyint(coordinate * extent * 256) / 256;
}

inline Color quantizePlate(Color pixel) {
  // The texture unit keeps four fractional bits and resolves half steps toward mid-gray.
  for (auto& value : pixel) value = std::floor(value + (value < 128 ? 17.f : 15.f) / 32);
  return pixel;
}

// The packed decoder folded a grayscale matte and premultiplied color into
// RGBA. The two inner columns are still neighbors in the source texture.
inline Color samplePackedEdge(const Sampler& size, Pixels data, UV uv) {
  const float x = plateCoordinate(uv.u, size.width);
  const float y = plateCoordinate(uv.v, size.height);
  auto pixel = size.sampleXY(data, x, y);
  if (x < .5f) {
    const float matte = size.sampleXY(data, size.width - .5f, y)[3];
    for (int c = 0; c < 3; ++c) pixel[c] = std::lerp(pixel[c], matte, .5f - x);
  } else if (x > size.width - .5f) {
    const float red = size.sampleXY(data, .5f, y)[0];
    pixel[3] = std::lerp(pixel[3], red, x - (size.width - .5f));
  }
  return quantizePlate(pixel);
}

inline Color samplePlate(const Sampler& size, Pixels data, UV uv, bool split = false) {
  if (split) uv.u *= .5f;
  const float y = plateCoordinate(uv.v, size.height);
  auto pixel = size.sampleXY(data, plateCoordinate(uv.u, size.width), y);
  if (split) {
    // Split plates store straight RGB on the right. Both fetches are quantized by the
    // texture unit before multiplying; the product then follows RGBA8 store rounding.
    auto rgb = rgba8::sampleXY(size, data, (uv.u + .5f) * size.width, y);
    const float alpha = rgba8::filtered(pixel[0]);
    for (int c = 0; c < 3; ++c) rgb[c] = rgba8::toByte(rgb[c] * alpha);
    rgb[3] = pixel[0];
    pixel = rgb;
  }
  return quantizePlate(pixel);
}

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
template<std::size_t tilePixels, std::size_t minimum = tilePixels, class Draw>
void parallelRows(const Sampler& image, Draw draw) {
#if defined(__APPLE__)
  static_assert(minimum > 0 && minimum <= tilePixels);
  // Small previews need several jobs; large frames keep the full tile to amortize dispatch.
  const auto pixels = std::clamp(image.width * image.height / 16, minimum, tilePixels);
  const auto rows = std::max<std::size_t>(1, pixels / image.width);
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
  parallelRows<16384, 4096>(image, [&](std::size_t begin, std::size_t end) {
    passRows(image, out, pixel, begin, end);
  });
}

inline void resampleViewport(const Sampler& source, Pixels src, const Sampler& target, Output dst) {
  if (source.width == target.width && source.height == target.height) {
    std::copy(src.begin(), src.end(), dst.begin());
    return;
  }
  parallelPass(target, dst, [&](float x, float y, std::size_t) {
    return texture(source, src, {x / target.width, y / target.height});
  });
}

}  // namespace qcut::transitions::ae
