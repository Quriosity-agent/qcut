#pragma once

#include <string_view>

namespace qcut::transitions::ae {

// Older QCUTAE1 importers kept the full duration for some compositions. Bind
// only known layouts so user graphs and new revisions retain their own clocks.
struct CompositionClock {
  std::string_view preset, version, base;
  double duration;
  int layers, textures;

  constexpr bool operator==(const CompositionClock&) const = default;
  constexpr double endTrim(double stored) const;
};

constexpr double CompositionClock::endTrim(double stored) const {
  constexpr double inset = 1e-5;
  if (stored != 0) {
    constexpr CompositionClock liquid{
        "ae-liquid", "4f3d7423079853528cb5b026ec8badc2", "graph", 1.24, 11, 1};
    return stored == inset && *this == liquid ? 0 : stored;
  }

  constexpr CompositionClock missingInset[] = {
    {"ae-airplane-ascent", "57db151e13d45720fcac6203ba5c2e13", "graph", 2.0, 11, 1},
    {"ae-balloon-party", "a18b2d22ce9aad16e7bcda2aaa545bad", "B", 2, 2, 1},
    {"ae-bite", "6f518181222498a1e61dda76fc633fe7", "graph", 0.9, 22, 2},
    {"ae-chalk-wipe", "0c8847f22daf619139445aed001e7926", "B", 2, 1, 1},
    {"ae-cherry-blossom", "4a19d6f52952af27b8659301d2117ff1", "clear", 2.0, 3, 1},
    {"ae-flower-burst", "7ba26ad8966b6d9ea6bc7dd11a054f4d", "B", 1.33333333333333, 3, 2},
    {"ae-frame-border", "bf524dbf29c34b7b354bc6ffb2452465", "graph", 2.0, 2, 2},
    {"ae-light-dissolve", "60b965b1fe43c91ae5f8cb19b82b5b49", "A", 2.0, 2, 2},
    {"ae-paper-curl", "14946b828b451a76fa6097e1411e0b47", "graph", 2.0, 6, 3},
    {"ae-paper-unfold", "bcf909eb0ce0783f8c468249437826e9", "graph", 2.0, 6, 3},
    {"ae-pixel-interference", "50518261bb49e9e6016f793a5202a9ac", "graph", 2.0, 1, 2},
    {"ae-pop-card", "4ba1f59ec0e81436180cf8b061e26ab6", "graph", 0.933333, 8, 0},
    {"ae-pop-flash", "de0dad6d7c18e4a6f341848c30c415f4", "graph", 2.0, 5, 1},
    {"ae-ring-dispersion", "9707db1d42ce6957c5a603fb97cdfc09", "graph", 1.033333, 7, 1},
    {"ae-sakura-flutter", "ecd91f7ebaa7817d7eab538a50147fb4", "A", 2.0, 4, 4},
    {"ae-scattered-snow", "3982224ea3c1b93e9d6aab2f3039dc78", "clear", 2.0, 3, 1},
    {"ae-sliding-film", "078e7d146770d27b34055c56ae547eea", "graph", 2.0, 11, 1},
    {"ae-tech-screen", "c4f5962187c0edf92214b5b37d4e02ea", "graph", 1.5, 6, 3},
    {"ae-tilt-reveal", "5e528175496005ab698956e2ae692828", "B", 2, 2, 2},
  };
  for (const auto& clock : missingInset) {
    if (*this == clock) return inset;
  }
  return stored;
}

}  // namespace qcut::transitions::ae
