#pragma once

#include "ae-layers.hpp"
#include "ae-warp-uv.hpp"
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>
#include <zlib.h>
#if defined(__APPLE__)
#include <mach-o/dyld.h>
#endif

namespace qcut::transitions::ae {

inline void checkMedia(bool valid) {
  if (!valid) throw std::runtime_error("Invalid or incomplete QCut AE media pack");
}

#if defined(__APPLE__)
inline std::filesystem::path bundledGraphs() {
  std::uint32_t length = 0;
  _NSGetExecutablePath(nullptr, &length);
  if (!length) return {};
  std::vector<char> buffer(length);
  if (_NSGetExecutablePath(buffer.data(), &length)) return {};
  const auto host = std::filesystem::canonical(buffer.data());
  if (host.filename() != "qcut-transition-host") return {};
  return host.parent_path() / "transition-graphs";
}
#endif

inline std::filesystem::path homeMedia(const std::string& file) {
  const char* home = std::getenv("HOME");
  if (!home || !*home) throw std::runtime_error("Missing QCut transition media root");
  return std::filesystem::path(home) / "Library/Application Support/QCut/TransitionMedia/v1" / file;
}

class MediaArchive {
  std::ifstream file_;
  std::uint64_t length_;
  std::string preset_, version_;

  std::uint32_t readUint() {
    std::array<unsigned char, 4> bytes;
    file_.read(reinterpret_cast<char*>(bytes.data()), bytes.size());
    return bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (std::uint32_t(bytes[3]) << 24);
  }

  struct Frame {
    std::uint64_t offset;
    std::uint32_t length;
  };

 public:
  struct Texture {
    Sampler size;
    std::vector<Frame> frames;
    std::vector<std::uint8_t> pixels;
    int index = -1;
  };

  template<class... Fields>
  void record(Fields&... fields) {
    std::array<char, 512> line{};
    file_.getline(line.data(), line.size());
    std::istringstream in(line.data());
    checkMedia(bool((in >> ... >> fields)) && (in >> std::ws).eof());
  }

  explicit MediaArchive(std::string_view id) {
    const bool layers = id.starts_with("ae-") && id.size() > 3 && id.size() <= 51;
    const bool sequence = id.starts_with("seq-") && id.size() > 4 && id.size() <= 52;
    checkMedia((layers || sequence) &&
               id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-") == id.npos);
    const auto file = std::string(id) + ".qcae";
    if (const char* root = std::getenv("QCUT_TRANSITION_MEDIA_ROOT"); root && *root) {
      open(id, std::filesystem::path(root) / file);
      return;
    }
#if defined(__APPLE__)
    static const auto bundle = bundledGraphs();
    if (!bundle.empty() && id.starts_with("ae-")) {
      const auto graph = bundle / file;
      if (std::filesystem::exists(std::filesystem::symlink_status(graph))) {
        open(id, graph);
        if (id == "ae-fusion-iris" || supportsWarpUV()) preferExtendedGraph(file);
        return;
      }
    }
#endif
    open(id, homeMedia(file));
  }

 private:
  MediaArchive() = default;

  void open(std::string_view id, const std::filesystem::path& path) {
    if (!std::filesystem::is_regular_file(std::filesystem::symlink_status(path))) {
      throw std::runtime_error("Missing QCut transition media for " + std::string(id));
    }
    file_.exceptions(std::ios::badbit | std::ios::failbit);
    file_.open(path, std::ios::binary | std::ios::ate);
    length_ = file_.tellg();
    checkMedia(length_ >= 128 && length_ <= (1ull << 31));
    file_.seekg(0);
    std::uint64_t bytes;
    std::string magic;
    record(magic, preset_, version_, bytes);
    checkMedia(magic == "QCUTAE1" && preset_ == id && bytes == length_ && file_.tellg() == 128 &&
               version_.size() == 32 && version_.find_first_not_of("0123456789abcdef") == version_.npos);
  }

#if defined(__APPLE__)
  bool canonicalHeader() {
    std::string header = "QCUTAE1 " + preset_ + " " + version_ + " " + std::to_string(length_);
    header.resize(127, ' ');
    std::array<char, 128> bytes;
    file_.seekg(0);
    file_.read(bytes.data(), bytes.size());
    return std::string_view(bytes.data(), bytes.size()) == header + "\n";
  }

  // A local extension must share the entire bundled graph prefix.
  void preferExtendedGraph(const std::string& file) {
    try {
      MediaArchive local;
      local.open(preset_, homeMedia(file));
      if (length_ <= 128 || length_ >= local.length_ || local.length_ > 512 * 1024 ||
          version_ != local.version_ || !local.canonicalHeader() || !canonicalHeader()) return;
      std::vector<char> graph(length_ - 128), prefix(graph.size());
      local.file_.read(prefix.data(), prefix.size());
      file_.read(graph.data(), graph.size());
      file_.seekg(128);
      if (prefix != graph) return;

      if (supportsWarpUV()) {
        local.readWarpUV();
      } else {
        for (const Sampler size : {Sampler{64, 1}, Sampler{256, 256}}) {
          auto map = local.readTexture();
          checkMedia(map.frames.size() == 1 && map.size.width == size.width &&
                     map.size.height == size.height);
          local.fetch(map, 0, true);
        }
      }
      local.finishIndex();
      local.file_.seekg(128);
      *this = std::move(local);
    } catch (const std::exception&) {
      // An unavailable or damaged optional pack must leave the built-in graph usable.
      file_.clear();
      file_.seekg(128);
    }
  }
#endif

 public:
  std::string_view preset() const { return preset_; }
  std::string_view version() const { return version_; }

  bool supportsWarpUV() const {
    return (preset_ == "ae-wave-blur" && version_ == "5fccfea14ae04ad513185fa97ba181c3") ||
           (preset_ == "ae-swipe-open" && version_ == "10dba108ec7358e5da62b4983cbb6ead");
  }

  WarpUV readWarpUV() {
    auto texture = readTexture();
    checkMedia(texture.frames.size() == 1 && texture.size.width == WarpUV::width &&
               texture.size.height == WarpUV::height);
    return WarpUV(fetch(texture, 0, true));
  }

  Texture readTexture() {
    const auto width = readUint(), height = readUint(), count = readUint();
    checkMedia(width && height && width <= 4096 && height <= 4096 && count && count <= 300);
    const auto maxBytes = compressBound(4ul * width * height);
    Texture tex{Sampler(width, height), {}, {}};
    for (std::uint32_t i = 0; i < count; ++i) {
      const auto length = readUint();
      const std::uint64_t offset = file_.tellg();
      checkMedia(length > 0 && length <= maxBytes && offset + length <= length_);
      tex.frames.push_back({offset, length});
      file_.seekg(offset + length);
    }
    return tex;
  }

  bool hasNextTexture() { return std::uint64_t(file_.tellg()) < length_; }
  void finishIndex() { checkMedia(std::uint64_t(file_.tellg()) == length_); }

  // Keep the frame index and just the most recently used image per texture.
  Pixels fetch(Texture& tex, int index, bool exact = false) {
    if (tex.index != index) {
      const auto& frame = tex.frames.at(index);
      std::vector<std::uint8_t> compressed(frame.length);
      file_.seekg(frame.offset);
      file_.read(reinterpret_cast<char*>(compressed.data()), frame.length);
      tex.index = -1;
      tex.pixels.resize(4 * tex.size.width * tex.size.height);
      uLongf bytes = tex.pixels.size();
      uLong consumed = compressed.size();
      checkMedia(uncompress2(tex.pixels.data(), &bytes, compressed.data(), &consumed) == Z_OK &&
                 bytes == tex.pixels.size() && (!exact || consumed == compressed.size()));
      tex.index = index;
    }
    return tex.pixels;
  }
};

}  // namespace qcut::transitions::ae
