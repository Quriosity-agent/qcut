#pragma once

#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <memory>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace qcut::stream {
using Frame = std::vector<std::uint8_t>;
using File = std::unique_ptr<std::FILE, decltype(&std::fclose)>;

inline File openPipe(const char* path, const char* mode) {
  if (!std::filesystem::is_fifo(path)) throw std::invalid_argument("Expected a named pipe");
  File pipe(std::fopen(path, mode), &std::fclose);
  if (!pipe) throw std::runtime_error("Cannot open RGBA pipe");
  std::setvbuf(pipe.get(), nullptr, _IONBF, 0);
  return pipe;
}

inline bool readFrame(std::FILE* input, Frame& frame) {
  const auto n = std::fread(frame.data(), 1, frame.size(), input);
  if (n == frame.size()) return true;
  if (!n && std::feof(input) && !std::ferror(input)) return false;
  throw std::runtime_error("Invalid or truncated RGBA frame");
}

inline void writeFrame(std::FILE* output, const Frame& frame) {
  if (std::fwrite(frame.data(), 1, frame.size(), output) != frame.size()) {
    throw std::runtime_error("Failed to write RGBA frame");
  }
}

// Only live window slots have storage. Oversized windows reuse the same
// anonymous file offsets throughout a render, even on a very long input.
class Slots {
 public:
  Slots(std::size_t capacity, std::size_t bytes)
      : capacity_(capacity), bytes_(bytes),
        memory_(std::min(capacity, memoryBudget / bytes)) {}

  void save(std::size_t index, const Frame& frame) {
    const auto slot = index % capacity_;
    if (slot < memory_.size()) {
      memory_[slot] = frame;
    } else {
      writeFrame(seek(slot), frame);
    }
  }

  void take(std::size_t index, Frame& frame) {
    const auto slot = index % capacity_;
    if (slot < memory_.size()) frame.swap(memory_[slot]);
    else load(index, frame);
  }

  void push(std::size_t index, Frame& frame) {
    const auto slot = index % capacity_;
    if (slot < memory_.size()) {
      memory_[slot].resize(bytes_);
      frame.swap(memory_[slot]);
    } else {
      save(index, frame);
    }
  }

  void load(std::size_t index, Frame& frame) {
    const auto slot = index % capacity_;
    if (slot < memory_.size()) {
      frame = memory_[slot];
    } else if (!readFrame(seek(slot), frame)) {
      throw std::runtime_error("Missing buffered transition frame");
    }
  }

  std::size_t spillBytes() const { return spilled_; }

 private:
  static constexpr std::size_t memoryBudget = 128 * 1024 * 1024;
  const std::size_t capacity_, bytes_;
  std::vector<Frame> memory_;
  File overflow_{nullptr, &std::fclose};
  std::size_t spilled_ = 0;

  std::FILE* seek(std::size_t slot) {
    if (!overflow_) overflow_.reset(std::tmpfile());
    const auto offset = (slot - memory_.size()) * bytes_;
    if (!overflow_ || std::fseek(overflow_.get(), static_cast<long>(offset), SEEK_SET)) {
      throw std::runtime_error("Cannot buffer transition frames");
    }
    spilled_ = std::max(spilled_, offset + bytes_);
    return overflow_.get();
  }
};

struct Cut {
  std::string_view preset;
  std::size_t center, frames;
  std::size_t start() const { return center - frames / 2; }
  std::size_t end() const { return start() + frames; }
};

inline void requireFit(bool fits) {
  if (!fits) {
    throw std::invalid_argument("Transition must fit both clips and span at least two frames");
  }
}

// Positions [first_, limit_) are decoded but still editable by later cuts.
class Window {
 public:
  Window(std::size_t capacity, std::size_t bytes, std::FILE* output)
      : slots_(capacity, bytes), capacity_(capacity), output_(output), scratch_(bytes) {}

  std::size_t count() const { return limit_; }
  std::size_t spillBytes() const { return slots_.spillBytes(); }

  void retainTail(std::FILE* a, std::size_t half) {
    Frame oldest(scratch_.size());
    while (readFrame(a, scratch_)) {
      if (limit_ - first_ < half) {
        append();
        continue;
      }
      slots_.take(first_++, oldest);
      writeFrame(output_, oldest);
      append();
    }
    requireFit(limit_ >= half);
  }

  void advance(std::FILE* input, std::size_t until) {
    while (first_ < until) {
      if (first_ < limit_) {
        slots_.load(first_, scratch_);
      } else {
        requireFit(readFrame(input, scratch_));
        ++limit_;
      }
      writeFrame(output_, scratch_);
      ++first_;
    }
  }

  void read(std::FILE* input, std::size_t index, Frame& frame) {
    while (index >= limit_) {
      requireFit(readFrame(input, scratch_));
      append();
    }
    slots_.load(index, frame);
  }

  void replace(std::size_t index, std::size_t nextStart, const Frame& frame) {
    if (index == first_ && index < nextStart) {
      writeFrame(output_, frame);
      ++first_;
    } else {
      slots_.save(index, frame);
    }
  }

  void finish(std::FILE* input) {
    advance(input, limit_);
    while (readFrame(input, scratch_)) {
      writeFrame(output_, scratch_);
      ++limit_;
    }
    if (std::fflush(output_)) throw std::runtime_error("Failed to flush RGBA output");
  }

 private:
  Slots slots_;
  const std::size_t capacity_;
  std::FILE* output_;
  Frame scratch_;
  std::size_t first_ = 0, limit_ = 0;

  void append() {
    if (limit_ - first_ >= capacity_) throw std::logic_error("Transition window overflow");
    slots_.push(limit_++, scratch_);
  }
};
}  // namespace qcut::stream
