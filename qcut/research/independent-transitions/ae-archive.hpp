#pragma once

#include "ae-layers.hpp"
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>
#include <zlib.h>

namespace qcut::transitions::ae {

inline void checkMedia(bool valid) {
  if (!valid) throw std::runtime_error("Invalid or incomplete QCut AE media pack");
}

inline std::filesystem::path mediaRoot() {
  if (const char* root = std::getenv("QCUT_TRANSITION_MEDIA_ROOT"); root && *root) return root;
  const char* home = std::getenv("HOME");
  if (!home || !*home) throw std::runtime_error("Missing QCut transition media root");
  return std::filesystem::path(home) / "Library/Application Support/QCut/TransitionMedia/v1";
}

class MediaArchive {
  std::ifstream file_;
  std::uint64_t length_;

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
    const auto path = mediaRoot() / (std::string(id) + ".qcae");
    if (!std::filesystem::is_regular_file(std::filesystem::symlink_status(path))) {
      throw std::runtime_error("Missing QCut transition media for " + std::string(id));
    }
    file_.exceptions(std::ios::badbit | std::ios::failbit);
    file_.open(path, std::ios::binary | std::ios::ate);
    length_ = file_.tellg();
    checkMedia(length_ >= 128 && length_ <= (1ull << 31));
    file_.seekg(0);
    std::uint64_t bytes;
    std::string magic, name, version;
    record(magic, name, version, bytes);
    checkMedia(magic == "QCUTAE1" && name == id && bytes == length_ && file_.tellg() == 128 &&
               version.size() == 32 && version.find_first_not_of("0123456789abcdef") == version.npos);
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

  void finishIndex() { checkMedia(std::uint64_t(file_.tellg()) == length_); }

  // Keep the frame index and just the most recently used image per texture.
  Pixels fetch(Texture& tex, int index) {
    if (tex.index != index) {
      const auto& frame = tex.frames.at(index);
      std::vector<std::uint8_t> compressed(frame.length);
      file_.seekg(frame.offset);
      file_.read(reinterpret_cast<char*>(compressed.data()), frame.length);
      tex.index = -1;
      tex.pixels.resize(4 * tex.size.width * tex.size.height);
      uLongf bytes = tex.pixels.size();
      checkMedia(uncompress(tex.pixels.data(), &bytes, compressed.data(), compressed.size()) == Z_OK &&
                 bytes == tex.pixels.size());
      tex.index = index;
    }
    return tex.pixels;
  }
};

}  // namespace qcut::transitions::ae
