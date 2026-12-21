#pragma once

#include "ae-animated-value.hpp"

namespace qcut::transitions::ae {

inline Track<2> readSpatialPath(MediaArchive& archive, double units) {
  int count;
  archive.record(count);
  checkMedia(count >= 1 && count <= 31);
  std::vector<Segment<2>> segments;
  for (int i = 0; i < count; ++i) {
    Segment<2> step{};
    Point<2> first{}, last{};
    auto& curve = step.easing;
    archive.record(step.start, step.end, curve.x1, curve.y1, curve.x2, curve.y2,
                   step.from[0], step.from[1], first[0], first[1], last[0], last[1],
                   step.to[0], step.to[1]);
    checkMedia(step.start >= 0 && step.end <= 60 && step.start < step.end &&
               (!i || step.start == segments.back().end));
    for (double c : {curve.x1, curve.y1, curve.x2, curve.y2}) checkMedia(c >= 0 && c <= 1);
    for (auto point : {step.from, first, last, step.to}) {
      for (double c : point) checkMedia(std::abs(c) <= 16);
    }
    // The path solver uses a fixed distance epsilon in design pixels.
    for (auto point : {&step.from, &first, &last, &step.to}) {
      for (auto& c : *point) c *= units;
    }
    step.path.emplace(step.from, first, last, step.to);
    segments.push_back(std::move(step));
  }
  return Track<2>(std::move(segments));
}

}  // namespace qcut::transitions::ae
