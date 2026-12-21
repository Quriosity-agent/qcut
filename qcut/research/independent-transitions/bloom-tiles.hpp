#pragma once

#include "ae-layers.hpp"
#include <memory>

namespace qcut::transitions {

class BloomTiles {
  struct Frames;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  BloomTiles(std::size_t width, std::size_t height);
  ~BloomTiles();
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
