#include "axis-motion.hpp"
#include "scan.hpp"
#include "tile-split.hpp"
#include "strobe.hpp"
#include "blend-blur.hpp"
#include "motion-trail.hpp"
#include "shake.hpp"
#include "blend.hpp"
#include "geometry.hpp"
#include "move-left.hpp"
#include "page-turn.hpp"

#include <charconv>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <memory>
#include <string>
#include <string_view>

namespace {
namespace fs = std::filesystem;
using Frame = std::vector<std::uint8_t>;

struct Request {
  fs::path inputA;
  fs::path inputB;
  fs::path output;
  std::size_t width;
  std::size_t height;
  std::size_t frames;
  std::string_view preset;
};

Request parseRequest(int argc, char** argv) {
  std::map<std::string, std::string_view> options;
  if (argc != 15) {
    throw std::invalid_argument(
        "Expected --preset ID --input-a A --input-b B --output OUT "
        "--width W --height H --frames N");
  }
  for (int i = 1; i < argc; i += 2) {
    options.emplace(argv[i], argv[i + 1]);
  }
  auto read = [&](const std::string& name) {
    const auto it = options.find(name);
    if (it == options.end() || it->second.empty()) {
      throw std::invalid_argument("Missing " + name);
    }
    return it->second;
  };
  auto number = [&](const std::string& name, unsigned limit) {
    auto token = read(name);
    unsigned value = 0;
    const auto end = token.data() + token.size();
    const auto result = std::from_chars(token.data(), end, value);
    if (result.ec != std::errc{} || result.ptr != end || !value || value > limit) {
      throw std::invalid_argument("Invalid " + name);
    }
    return value;
  };
  const auto preset = read("--preset");
  return {read("--input-a"), read("--input-b"), read("--output"),
          number("--width", 16384), number("--height", 16384),
          number("--frames", 1200), preset};
}

std::uintmax_t frameCount(const fs::path& path, std::size_t bytes) {
  if (!fs::is_regular_file(path)) throw std::runtime_error("Invalid input file");
  const auto length = fs::file_size(path);
  if (!length || length % bytes) throw std::runtime_error("Invalid RGBA length");
  return length / bytes;
}

template <class Action>
void withEffect(std::string_view id, std::size_t width, std::size_t height, Action action) {
  using namespace qcut::transitions;
  if (id == "move-left") return action(MoveLeft(width, height));
  if (id == "page-turn") return action(PageTurn(width, height));
  if (AxisMotion::supports(id)) return action(AxisMotion(width, height, id));
  if (Blend::supports(id)) return action(Blend(width, height, id));
  if (Geometry::supports(id)) return action(Geometry(width, height, id));
  if (BlendBlur::supports(id)) return action(BlendBlur(width, height, id));
  if (MotionTrail::supports(id)) return action(MotionTrail(width, height, id));
  if (Shake::supports(id)) return action(Shake(width, height, id));
  if (TileSplit::supports(id)) return action(TileSplit(width, height, id));
  if (Strobe::supports(id)) return action(Strobe(width, height, id));
  if (Scan::supports(id)) return action(Scan(width, height, id));
  throw std::invalid_argument("Unsupported transition preset: " + std::string(id));
}

// Probe every advertised ID in one process before enabling desktop cards.
void probe(std::string_view id) {
  constexpr std::size_t width = 16, height = 8;
  Frame a(width * height * 4, 255), b(a.size(), 255), output(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    a[i] = static_cast<std::uint8_t>(i);
    b[i + 1] = static_cast<std::uint8_t>(255 - a[i]);
  }
  withEffect(id, width, height, [&](auto effect) {
    for (const auto p : {0.25, 0.5, 0.75}) {
      std::fill(output.begin(), output.end(), 0);
      effect.render(a, b, output, p);
      if (std::all_of(output.begin(), output.end(), [](auto v) { return v == 0; })) {
        throw std::runtime_error("Empty transition frame: " + std::string(id));
      }
    }
  });
}

void render(const Request& request) {
  const auto bytes = request.width * request.height * 4;
  const auto framesA = frameCount(request.inputA, bytes);
  const auto framesB = frameCount(request.inputB, bytes);
  const auto half = request.frames / 2;
  if (!half || half > framesA || request.frames - half > framesB) {
    throw std::invalid_argument("Transition must fit both clips and span at least two frames");
  }
  std::ifstream a(request.inputA, std::ios::binary);
  std::ifstream b(request.inputB, std::ios::binary);
  a.exceptions(std::ios::failbit | std::ios::badbit);
  b.exceptions(std::ios::failbit | std::ios::badbit);
  Frame left(bytes), right(bytes), output(bytes);
  std::unique_ptr<std::FILE, decltype(&std::fclose)> file(
      std::fopen(request.output.string().c_str(), "wbx"), &std::fclose);
  if (!file) throw std::runtime_error("Cannot create exclusive RGBA output");

  auto read = [bytes](std::istream& src, Frame& frame) {
    src.read(reinterpret_cast<char*>(frame.data()), bytes);
  };
  auto write = [&](const Frame& frame) {
    if (std::fwrite(frame.data(), 1, bytes, file.get()) != bytes) {
      throw std::runtime_error("Failed to write RGBA frame");
    }
  };
  auto copy = [&](std::istream& src, std::uintmax_t count) {
    for (std::uintmax_t i = 0; i < count; ++i) {
      read(src, output);
      write(output);
    }
  };
  try {
    copy(a, framesA - half);
    read(b, right);
    withEffect(request.preset, request.width, request.height, [&](auto effect) {
      for (std::size_t k = 0; k < request.frames; ++k) {
        // B holds its first frame through the cut, A holds its last after it.
        if (k < half) read(a, left);
        if (k > half) read(b, right);
        if (k == 0) {
          write(left);
        } else if (k == 2 * half) {
          write(right);
        } else {
          // Even windows stop one tick short of 1.0.
          effect.render(left, right, output, double(k) / (2 * half));
          write(output);
        }
      }
    });
    copy(b, framesB - (request.frames - half));
    if (std::fclose(file.release()) != 0) {
      throw std::runtime_error("Failed to flush RGBA output");
    }
  } catch (...) {
    file.reset();
    std::error_code ignored;
    fs::remove(request.output, ignored);
    throw;
  }
}
}  // namespace

int main(int argc, char** argv) {
  try {
    if (argc > 2 && std::string_view(argv[1]) == "--check-presets") {
      for (int i = 2; i < argc; ++i) probe(argv[i]);
    } else {
      render(parseRequest(argc, argv));
    }
    return 0;
  } catch (const std::exception& error) {
    std::cerr << error.what() << '\n';
    return 1;
  }
}
