#pragma once

#include "ae-layers.hpp"
#include <memory>

namespace qcut::transitions {

class ProjectedEffect {
  struct Frames;
  Sampler image_;
  AEInputs inputs_;
  std::unique_ptr<Frames> frames_;

 public:
  static bool supports(std::string_view id);
  ProjectedEffect(std::size_t width, std::size_t height, std::string_view id);
  ~ProjectedEffect();
  ProjectedEffect(std::size_t width, std::size_t height, std::string_view id,
                  std::string_view schedule);
  void render(Pixels a, Pixels b, Output out, double progress);
};

}  // namespace qcut::transitions
