#include "spin-blur.hpp"
#ifdef QCUT_METAL_BLOOM_TILES
#include "bloom-tiles.hpp"
#endif
#ifdef QCUT_METAL_LENS
#include "lens-effect.hpp"
#endif
#ifdef QCUT_METAL_PIVOT_SHAKE
#include "pivot-shake.hpp"
#endif
#ifdef QCUT_METAL_SHAKE_ZOOM
#include "shake-zoom.hpp"
#endif
#ifdef QCUT_METAL_BOKEH
#include "bokeh.hpp"
#include "sticky-note.hpp"
#include "soft-halo.hpp"
#endif
#ifdef QCUT_METAL_PROJECTED
#include "projected-effect.hpp"
#endif
#include "camera-effect.hpp"
#include "window-effect.hpp"
#include "channel-blur.hpp"
#include "flash-gate.hpp"
#include "split-motion.hpp"
#include "ae-directional-clips.hpp"
#include "ae-focus-push.hpp"
#include "ae-twist.hpp"
#ifdef QCUT_AE_MEDIA
#include "ae-composition.hpp"
#include "sequence.hpp"
#endif
#include "complex-blur.hpp"
#include "depth-effect.hpp"
#ifdef QCUT_METAL_PARTICLES
#include "particle-effect.hpp"
#endif
#include "smoke.hpp"
#include "band-slide.hpp"
#include "flash-strips.hpp"
#include "ae-ripple.hpp"
#include "ae-diagonal-scan.hpp"
#include "ae-electric.hpp"
#include "ae-compression.hpp"
#include "strong-rays.hpp"
#include "ae-forward-cards.hpp"
#include "ae-rays.hpp"
#include "pearl-blur.hpp"
#include "ae-mercury-dissolve.hpp"
#include "ae-card-trail.hpp"
#include "corner-swing.hpp"
#include "shake-recede.hpp"
#include "lua-grand-disc.hpp"
#include "rgb-flash.hpp"
#include "sequence-triple.hpp"
#include "soft-memory.hpp"
#include "wave-slide.hpp"
#include "circle-split.hpp"
#include "axis-motion.hpp"
#include "scan.hpp"
#include "tile-split.hpp"
#include "strobe.hpp"
#include "stream-frames.hpp"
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
using qcut::stream::Frame;
using qcut::stream::Cut;

struct Request {
  fs::path inputA;
  fs::path inputB;
  fs::path output;
  std::size_t width;
  std::size_t height;
  std::size_t frames;
  std::string_view preset;
};

std::size_t parseNumber(std::string_view token, std::size_t limit, const std::string& name) {
  std::size_t value = 0;
  const auto end = token.data() + token.size();
  const auto result = std::from_chars(token.data(), end, value);
  if (result.ec != std::errc{} || result.ptr != end || !value || value > limit) {
    throw std::invalid_argument("Invalid " + name);
  }
  return value;
}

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
    return parseNumber(read(name), limit, name);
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
void withEffect(std::string_view id, std::size_t width, std::size_t height, Action action,
                std::size_t intervals = 0) {
  [[maybe_unused]] const double step = intervals ? 1. / intervals : 0;
  using namespace qcut::transitions;
  // Each cut carries its own layout seed or startup timing in the host protocol.
  if (const auto split = id.find('@'); split != std::string_view::npos) {
    const auto preset = id.substr(0, split);
    auto token = id.substr(split + 1);
    if (preset == "camera-tunnel") {
      const auto clock = camera::TunnelClock::parse(token);
      return action(CameraEffect(width, height, preset, intervals,
                                 camera::ScatterStream::defaultSeed, clock));
    }
    camera::TweenClock clock;
    if (token.starts_with("t")) {
      token.remove_prefix(1);
#ifdef QCUT_METAL_PROJECTED
      if (ProjectedEffect::supports(preset))
        return action(ProjectedEffect(width, height, preset, token));
#endif
      const auto tracks = preset == "camera-screen-spin" ? 3 : preset == "camera-flash-fall" ? 5 : 0;
      if (!tracks) throw std::invalid_argument("Unsupported tween clock");
      const auto at = token.find('@');
      clock = camera::TweenClock::parse(token.substr(0, at), tracks);
      if (at == token.npos)
        return action(CameraEffect(width, height, preset, intervals, {}, clock));
      token.remove_prefix(at + 1);
    }
    if (!CameraEffect::usesLayout(preset)) throw std::invalid_argument("Invalid camera layout");
    if (token.starts_with("d"))
      return action(CameraEffect(width, height, preset, intervals,
                                 camera::ScatterStream::replay(token.substr(1)), clock));
    std::uint32_t seed = 0;
    const auto end = token.data() + token.size();
    const auto result = std::from_chars(token.data(), end, seed);
    if (result.ec != std::errc{} || result.ptr != end)
      throw std::invalid_argument("Invalid camera layout seed");
    return action(CameraEffect(width, height, preset, intervals, seed, clock));
  }
  if (id == "move-left") return action(MoveLeft(width, height));
  if (ae::FocusPush::supports(id)) return action(ae::FocusPush(width, height, id));
  if (id == "twister") return action(ae::Twist(width, height));
  if (ae::DirectionalClip::supports(id)) return action(ae::DirectionalClip(width, height, id));
#ifdef QCUT_AE_MEDIA
  if (id.starts_with("seq-")) return action(Sequence(width, height, id, step));
  if (id.starts_with("ae-")) return action(ae::Composition(width, height, id, step));
#endif
  if (ComplexBlur::supports(id)) return action(ComplexBlur(width, height, id));
  if (ChannelBlur::supports(id)) return action(ChannelBlur(width, height, id));
  if (WindowEffect::supports(id)) return action(WindowEffect(width, height, id));
  if (CameraEffect::supports(id)) return action(CameraEffect(width, height, id, intervals));
#ifdef QCUT_METAL_BLOOM_TILES
  if (id == "bloom-tiles") return action(BloomTiles(width, height));
#endif
#ifdef QCUT_METAL_LENS
  if (id == "lens-pull" || id == "vertical-glow") return action(LensEffect(width, height, id));
#endif
#ifdef QCUT_METAL_PIVOT_SHAKE
  if (id == "pivot-shake" || id == "pivot-shake-ii") return action(PivotShake(width, height, id));
#endif
#ifdef QCUT_METAL_SHAKE_ZOOM
  if (id == "shake-zoom") return action(ShakeZoom(width, height));
#endif
#ifdef QCUT_METAL_BOKEH
  if (id == "soft-halo") return action(SoftHalo(width, height));
  if (id == "sticky-note") return action(StickyNote(width, height));
  if (id == "bubble-blur") return action(Bokeh(width, height));
#endif
#ifdef QCUT_METAL_PROJECTED
  if (ProjectedEffect::supports(id)) return action(ProjectedEffect(width, height, id));
#endif
  if (SpinBlur::supports(id)) return action(SpinBlur(width, height, id));
  if (FlashGate::supports(id)) return action(FlashGate(width, height, id));
  if (SplitMotion::supports(id)) return action(SplitMotion(width, height, id));
  if (DepthEffect::supports(id)) return action(DepthEffect(width, height, id, intervals));
#ifdef QCUT_METAL_PARTICLES
  if (id == "particle-field") return action(ParticleField(width, height));
#endif
  if (id == "band-slide") return action(BandSlide(width, height));
  if (id == "pearl-blur") return action(PearlBlur(width, height));
  if (id == "mercury-dissolve") return action(MercuryDissolve(width, height));
  if (id == "card-trail") return action(CardTrail(width, height));
  if (id == "corner-swing") return action(CornerSwing(width, height));
  if (id == "shake-recede") return action(ShakeRecede(width, height));
  if (id == "lua-grand-disc") return action(GrandDisc(width, height));
  if (id == "lua-rgb-flash") return action(RgbFlash(width, height));
  if (id == "lua-triple-flash") return action(TripleFlash(width, height));
  if (id == "soft-memory") return action(SoftMemory(width, height));
  if (id == "wave-slide-right") return action(WaveSlide(width, height));
  if (id == "ripple-dissolve") return action(RippleDissolve(width, height));
  if (id == "diagonal-scan") return action(DiagonalScan(width, height));
  if (id == "electric-current") return action(ElectricCurrent(width, height));
  if (id == "compression-fold") return action(CompressionFold(width, height));
  if (id == "strong-rays") return action(StrongRays(width, height));
  if (id == "forward-cards") return action(ae::ForwardCards(width, height, step));
  if (id == "light-rays") return action(LightRays(width, height));
  if (id == "flash-strips") return action(FlashStrips(width, height));
  if (id == "circle-split") return action(CircleSplit(width, height));
  if (id == "page-turn") return action(PageTurn(width, height));
  if (AxisMotion::supports(id)) return action(AxisMotion(width, height, id));
  if (Blend::supports(id)) return action(Blend(width, height, id));
  if (Geometry::supports(id)) return action(Geometry(width, height, id));
  if (BlendBlur::supports(id)) return action(BlendBlur(width, height, id));
  if (MotionTrail::supports(id)) return action(MotionTrail(width, height, id));
  if (Shake::supports(id)) return action(Shake(width, height, id));
  if (TileSplit::supports(id)) return action(TileSplit(width, height, id));
  if (Strobe::supports(id)) return action(Strobe(width, height, id));
  if (Smoke::supports(id)) return action(Smoke(width, height));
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
      // Both cards have left the frame at the exact midpoint of Window Slide.
      if (id == "window-slide" && p == .5) continue;
      if (std::all_of(output.begin(), output.end(), [](auto v) { return v == 0; })) {
        throw std::runtime_error("Empty transition frame: " + std::string(id));
      }
    }
  });
}

template<class ReadA, class ReadB, class Write>
void renderCut(Cut cut, std::size_t width, std::size_t height,
               Frame& left, Frame& right, Frame& output,
               ReadA readA, ReadB readB, Write write) {
  const auto half = cut.frames / 2;
  readB(cut.center, right);
  withEffect(cut.preset, width, height, [&](auto effect) {
    for (std::size_t k = 0; k < cut.frames; ++k) {
      const auto index = cut.start() + k;
      // B holds its first frame through the cut, A holds its last after it.
      if (k < half) readA(index, left);
      if (k > half) readB(index, right);
      if (k == 0) {
        write(index, left);
      } else if (k == 2 * half) {
        write(index, right);
      } else {
        // Even windows stop one tick short of 1.0.
        effect.render(left, right, output, double(k) / (2 * half));
        write(index, output);
      }
    }
  }, 2 * half);
}

std::vector<Cut> readCuts(int argc, char** argv, bool pair) {
  if (argc < 9 || (argc - 6) % 3 || argc > 6 + 64 * 3 || (pair && argc != 9)) {
    throw std::invalid_argument("Expected one clip pair or 1 to 64 ordered timeline cuts");
  }
  std::vector<Cut> cuts;
  for (int i = 6; i < argc; i += 3) {
    const auto frames = parseNumber(argv[i + 2], 1200, "window length");
    // For two decoders the center is known only after A reaches EOF.
    const auto center = pair ? frames / 2 : parseNumber(argv[i + 1], 9007199254740991ULL, "cut");
    qcut::stream::requireFit(frames >= 2 && center >= frames / 2);
    if (!cuts.empty() && cuts.back().center > center) {
      throw std::invalid_argument("Cuts must be in timeline order");
    }
    cuts.push_back({argv[i + (pair ? 1 : 0)], center, frames});
  }
  return cuts;
}

void stream(int argc, char** argv, bool pair) {
  using namespace qcut::stream;
  auto cuts = readCuts(argc, argv, pair);
  const auto width = parseNumber(argv[2], 16384, "width");
  const auto height = parseNumber(argv[3], 16384, "height");
  const auto bytes = width * height * 4;
  auto input = openPipe(argv[4], "rb");
  auto output = openPipe(argv[5], "wb");

  // A later, wider transition can start before an earlier, narrower one.
  // Keep every frame that any remaining cut can still overwrite.
  std::vector<std::size_t> earliest(cuts.size() + 1, SIZE_MAX);
  std::size_t capacity = 0;
  for (auto i = cuts.size(); i-- > 0;) {
    const auto& cut = cuts[i];
    earliest[i] = std::min(cut.start(), earliest[i + 1]);
    capacity = std::max(capacity, cut.center + 1 - earliest[i]);
    if (cut.end() > earliest[i + 1]) {
      capacity = std::max(capacity, cut.end() - earliest[i + 1]);
    }
  }
  Window window(capacity, bytes, output.get());
  if (pair) {
    window.retainTail(input.get(), cuts[0].frames / 2);
    input = openPipe(argv[6], "rb");
    cuts[0].center = window.count();
    earliest[0] = cuts[0].start();
  }
  Frame left(bytes), right(bytes), result(bytes);
  auto read = [&](auto index, Frame& frame) { window.read(input.get(), index, frame); };
  for (std::size_t i = 0; i < cuts.size(); ++i) {
    window.advance(input.get(), earliest[i]);
    std::cout << "cut " << i << std::endl;
    renderCut(cuts[i], width, height, left, right, result, read, read,
              [&](auto index, const Frame& frame) {
                window.replace(index, earliest[i + 1], frame);
              });
  }
  window.finish(input.get());
  std::cout << "spill " << window.spillBytes() << "\nframes " << window.count() << std::endl;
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
    renderCut({request.preset, framesA, request.frames}, request.width, request.height,
              left, right, output, [&](auto, Frame& frame) { read(a, frame); },
              [&](auto, Frame& frame) { read(b, frame); },
              [&](auto, const Frame& frame) { write(frame); });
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
    const std::string_view mode = argc > 1 ? argv[1] : "";
    if (mode == "--stream-pair" || mode == "--stream-timeline") {
      stream(argc, argv, mode == "--stream-pair");
    } else if (argc > 2 && mode == "--check-presets") {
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
