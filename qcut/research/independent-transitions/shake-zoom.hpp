#pragma once

#include "ae-layers.hpp"
#include <memory>

namespace qcut::transitions {

class ShakeZoom {
  struct Frames;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  ShakeZoom(std::size_t width, std::size_t height);
  ~ShakeZoom();
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
