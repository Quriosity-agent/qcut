#pragma once

#include "ae-layers.hpp"

namespace qcut::transitions {

class SoftHalo {
  Sampler image_;
  AEInputs inputs_;

 public:
  SoftHalo(std::size_t width, std::size_t height) : image_(width, height) {}
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
