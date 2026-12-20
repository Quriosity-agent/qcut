#pragma once

#include "ae-animated-value.hpp"

namespace qcut::transitions::ae {

class VideoSeek {
  int frames_ = 0;
  AnimatedValue speed_, global_;
  std::optional<AnimatedValue> sequenceTime_;
  mutable int previous_ = 0;
  mutable bool direct_ = false;

 public:
  void read(MediaArchive& archive) {
    bool remap;
    archive.record(frames_, remap);
    checkMedia(frames_ >= 1 && frames_ <= 240);
    speed_.read(archive, -100, 100);
    global_.read(archive, -100, 100);
    if (remap) sequenceTime_.emplace().read(archive, 0, 60);
  }

  int frame(double at, double local, double fps, int decoded, bool loop) const {
    checkMedia(frames_ <= 2 * decoded);
    const double time = sequenceTime_ ? sequenceTime_->value(at) : local;
    const float speed = std::clamp(float(speed_.value(at) * global_.value(at)), .1f, 10.f);
    // Fixed seek adds half a frame before applying the node's playback speed.
    const int requested = int(std::floor((time * fps + .5) * speed));
    const int seek = loop ? requested % frames_ : std::min(requested, frames_ - 1);
    // A rewind to frame zero primes the decoder with the first plate. A
    // nonzero backward seek or a jump beyond 25 frames restarts decoding.
    if (seek < previous_ || seek - previous_ > 25) direct_ = seek == 0;
    previous_ = seek;
    if (direct_) return seek % decoded;
    // A VFR track can expose more seek positions than decoded frames.
    // Crossing the decoder's end consumes another priming frame.
    return std::max(0, seek > decoded ? seek - decoded - 2 : seek - 1);
  }
};

}  // namespace qcut::transitions::ae
