#pragma once

#include "ae-archive.hpp"
#include <array>
#include <bit>
#include <cmath>

namespace qcut::transitions::ae {

template<std::size_t N>
std::array<float, N> vatValues(const std::uint8_t* p) {
  std::array<float, N> result;
  for (auto& value : result) {
    const std::uint32_t bits = p[0] | (p[1] << 8) | (p[2] << 16) | (std::uint32_t(p[3]) << 24);
    value = std::bit_cast<float>(bits);
    checkMedia(std::isfinite(value) && std::abs(value) < 4);
    p += 4;
  }
  return result;
}

}  // namespace qcut::transitions::ae
