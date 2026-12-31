#pragma once
#include "camera-puzzle.hpp"
#include "camera-scatter-stream.hpp"
#include "orbit-camera.hpp"
#include <numbers>

namespace qcut::transitions::camera {

// The layout orders tiles with a random comparison. The comparison schedule
// determines both the permutation and the start of the depth draw stream.
// Such comparisons do not satisfy std::sort's strict weak ordering.
inline void shuffleCollage(ScatterStream& stream, int* tiles, int count) {
  const auto before = [&](int a, int b) {
    const double draw = stream.next();
    return draw == .5 ? a < b : draw < .5;
  };
  if (count <= 6) {
    for (int i = 1; i < count; ++i) {
      int j = i;
      while (j > 0 && !before(tiles[j - 1], tiles[j])) {
        std::swap(tiles[j - 1], tiles[j]);
        --j;
      }
    }
    return;
  }

  const int step = count / 4;
  const int a = step, b = 2 * step, c = 3 * step;
  const bool first = before(tiles[a], tiles[b]);
  int pivot = b;
  if (first != before(tiles[b], tiles[c]))
    pivot = before(tiles[a], tiles[c]) == first ? c : a;
  std::swap(tiles[0], tiles[pivot]);

  int left = 1, right = count - 1;
  while (left <= right) {
    if (before(tiles[0], tiles[left])) {
      while (left < right && before(tiles[0], tiles[right])) --right;
      if (left == right) break;
      std::swap(tiles[left], tiles[right]);
      --right;
    }
    ++left;
  }
  std::swap(tiles[0], tiles[left - 1]);

  // The smaller partition draws first, with ties going to the left.
  const int low = left - 1, high = count - left;
  if (low <= high) {
    shuffleCollage(stream, tiles, low);
    shuffleCollage(stream, tiles + left, high);
  } else {
    shuffleCollage(stream, tiles + left, high);
    shuffleCollage(stream, tiles, low);
  }
}

inline double collageEase(double phase) {
  return .5 - .5 * std::cos(std::numbers::pi * phase);
}

inline std::array<Vec, 2> collageEyes(double ms) {
  const auto eye = [](double shift) {
    return Vec{float(shift), float(shift), float(12 + shift)};
  };
  const auto rise = eye(10 * collageEase(ranked(ms, 50, 350, 78)));
  const auto fall = eye(10 * (1 - collageEase(ranked(ms, 1500, 400, 0))));
  if (ms <= 1510) return {fall, rise};
  return {rise, fall};
}

inline auto collageRanks(ScatterStream& stream) {
  int order[36];
  std::array<int, 36> rank;
  for (int i = 0; i < 36; ++i) order[i] = i;
  shuffleCollage(stream, order, 36);
  for (int i = 0; i < 36; ++i) rank[order[i]] = i;
  stream.requireRemaining(36);
  return rank;
}

template <typename Place>
inline void collageTiles(double ms, ScatterStream stream, Place place) {
  const auto rank = collageRanks(stream);

  const double settle = ms >= 1800 ? 0 : std::cos(phaseAt(ms, 1400, 400) * std::numbers::pi * .5);
  const float fade = collageEase(ranked(ms, 200, 1200, 75));
  for (int i = 0; i < 36; ++i) {
    const double delay = 200 + double(rank[i]) / 35 * 680;
    // The 240 ms blur precedes pending tiles. At 200 ms the global mix wins its tie.
    const int pending = 74 - rank[i] + (delay < 240) + (rank[i] == 0);
    const double motion = collageEase(ranked(ms, delay, 520, pending));
    const float z = (stream.next() * 20 - 10) * motion * settle;
    const int col = i % 6, row = i / 6;
    place(col, row, Vec{2.f * col - 5, 5 - 2.f * row, z}, fade);
  }
}

inline depth::BoxView collageView(depth::OrbitCamera& camera, double p) {
  const auto eyes = collageEyes(std::round(p * 1e6) * .002);
  camera.aim(eyes[0]);
  return camera.aim(eyes[1]);
}

using CollageTrack = depth::OrbitTrack<collageView>;

inline Scene spaceCollage(Pixels a, double ms,
                         const ScatterStream& layout = ScatterStream::defaultSeed,
                         std::optional<depth::BoxView> view = std::nullopt) {
  if (!view) {
    depth::OrbitCamera camera;
    view = collageView(camera, ms / 2000);
  }
  Scene scene(view->eye, Composite::Premultiplied, 255, false, 216);
  scene.useSnappedFilteredMix();
  scene.useRasterDepth();
  collageTiles(ms, layout, [&](int col, int row, Vec center, float fade) {
    const auto box = view->project(center, {X * 2, Y * 2, Z * .01f});
    scene.box(a, center, X, Y, Z * .005f, 1.f / 6, col / 6.f, fade, 1.f / 6, row / 6.f, &box.clip);
  });
  return scene;
}

inline Lens collageLens(double ms) {
  const double c = ms > 1210 ? 0 : collageEase(ranked(ms, 200, 1000, 77));
  const double b = ms > 1110 ? 0 : collageEase(ranked(ms, 240, 860, 72));
  // The material uniform rounds before the shader scales the channel offset.
  const float shift = float(.1375 * c * c) * .1f;
  return {shift, -shift, float(9.5 * b), float(.48 * b), float(.35 * b), 12};
}

#ifdef QCUT_METAL_BOX
inline auto collageBoxes(const depth::BoxView& view, double ms, const ScatterStream& layout = ScatterStream::defaultSeed) {
  std::array<depth::BoxInstance, 36> boxes;
  collageTiles(ms, layout, [&](int col, int row, Vec center, float fade) {
    auto& box = boxes[row * 6 + col];
    box = view.project(center, {X * 2, Y * 2, Z * .01f});
    box.uv = {col / 6.f, (5 - row) / 6.f, 1.f / 6, 1.f / 6};
    box.amount = fade;
  });
  std::stable_sort(boxes.begin(), boxes.end(), [](const auto& a, const auto& b) {
    return a.clip[3][3] > b.clip[3][3];
  });
  return boxes;
}

inline depth::BoxLens collageBoxLens(double ms) {
  const auto lens = collageLens(ms);
  return {lens.redX, -lens.redY, lens.blur, lens.amount, lens.light, unsigned(lens.taps)};
}
#endif

}  // namespace qcut::transitions::camera
