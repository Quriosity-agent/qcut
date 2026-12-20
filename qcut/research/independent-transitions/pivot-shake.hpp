#pragma once

#include "ae-layers.hpp"
#include <memory>
#include <string_view>

namespace qcut::transitions {

class PivotShake {
  struct Frames;
  bool second_;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  PivotShake(std::size_t width, std::size_t height, std::string_view preset);
  ~PivotShake();
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
