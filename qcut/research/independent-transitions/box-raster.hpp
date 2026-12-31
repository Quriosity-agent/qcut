#pragma once

#include <memory>
#include <span>
#include "box-projection.hpp"

namespace qcut::transitions::depth {

struct BoxLens {
  float redX = 0, redY = 0, radius = 0, strength = 0;
  float highlight = 1;
  unsigned taps = 10;
  float prism = 0;
};

class BoxRaster {
  struct Frames;
  std::unique_ptr<Frames> frames_;

 public:
  BoxRaster();
  ~BoxRaster();
  enum class Material : unsigned {
    Tiles, Pages, Glass, Collapse, Voxel, Planes, TileGrid, Flash, ThinPanels,
    Columns, Pivot, Rolling, Glint, Cards, Folded, Tumble, Blocks, Mosaic, Saw
  };
  bool render(const Sampler& image, Pixels a, Pixels b, Output out,
              std::span<const BoxInstance> boxes, Material mode, BoxLens lens = {});
};

}  // namespace qcut::transitions::depth
