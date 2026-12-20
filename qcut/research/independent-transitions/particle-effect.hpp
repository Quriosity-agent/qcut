#pragma once

#include "ae-layers.hpp"
#include <memory>

namespace qcut::transitions {

class ParticleField {
  struct Frames;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  ParticleField(std::size_t width, std::size_t height);
  ~ParticleField();
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
