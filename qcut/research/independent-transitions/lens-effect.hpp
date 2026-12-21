#pragma once

#include "ae-layers.hpp"
#include <memory>
#include <string_view>

namespace qcut::transitions {

class LensEffect {
  struct Frames;
  bool pull_;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  LensEffect(std::size_t width, std::size_t height, std::string_view preset);
  ~LensEffect();
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
