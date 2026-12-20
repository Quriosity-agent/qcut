#pragma once

#include "ae-animated-value.hpp"

namespace qcut::transitions::ae {

class VideoSeek {
  int frames_ = 0;
  AnimatedValue speed_, global_;
  std::optional<AnimatedValue> sequenceTime_;
  mutable int previous_ = 0;
  std::vector<int> seekTable_;
  mutable std::optional<int> decoderOffset_;

 public:
  void read(MediaArchive& archive) {
    bool remap;
    archive.record(frames_, remap);
    checkMedia(frames_ >= 1 && frames_ <= 240);
    speed_.read(archive, -100, 100);
    global_.read(archive, -100, 100);
    if (remap) sequenceTime_.emplace().read(archive, 0, 60);
  }

  void readSeekTable(MediaArchive& archive) {
    for (int i = 0; i < frames_; ++i) {
      int index;
      archive.record(index);
      checkMedia(index >= 0 && index < 300 && (!i || index >= seekTable_.back()));
      seekTable_.push_back(index);
    }
  }

  int frame(double at, double local, double fps, int decoded, bool loop) const {
    checkMedia(frames_ <= 2 * decoded && (seekTable_.empty() || seekTable_.back() < decoded));
    const double time = sequenceTime_ ? sequenceTime_->value(at) : local;
    const float speed = std::clamp(float(speed_.value(at) * global_.value(at)), .1f, 10.f);
    // Fixed seek adds half a frame before applying the node's playback speed.
    const int requested = int(std::floor((time * fps + .5) * speed));
    const int seek = loop ? requested % frames_ : std::min(requested, frames_ - 1);
    // Sequential decode advances by the logical delta. Backward or long jumps
    // seek by timestamp and establish a new origin for subsequent frames.
    if (seek < previous_ || seek - previous_ > 25) {
      if (!seekTable_.empty()) decoderOffset_ = seekTable_[seek] - seek;
      else if (seek == 0) decoderOffset_ = 0;
      else decoderOffset_.reset();
    }
    previous_ = seek;
    if (decoderOffset_) return (seek + *decoderOffset_) % decoded;
    // A VFR track can expose more seek positions than decoded frames.
    // Crossing the decoder's end consumes another priming frame.
    return std::max(0, seek > decoded ? seek - decoded - 2 : seek - 1);
  }
};

}  // namespace qcut::transitions::ae
