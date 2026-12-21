#pragma once

#include <algorithm>
#include <array>
#include <cstddef>
#include <optional>
#include <span>
#include <stdexcept>

namespace qcut::transitions {

// Each node produces a new logical image. Edges only point at earlier nodes, so
// a recipe cannot introduce feedback or overwrite one of its own sampled inputs.
template<class Operation, std::size_t Capacity, std::size_t Surfaces>
class RenderGraph {
  static_assert(Capacity > 0 && Surfaces >= 2);

 public:
  struct Image {
    std::size_t index;
  };
  static constexpr Image a{0}, b{1};
  static constexpr std::size_t surfaces = Surfaces;

  struct Dispatch {
    Operation op;
    std::size_t input, other, output, mask;
  };

  class Plan {
    friend class RenderGraph;
    std::array<Dispatch, Capacity> steps_{};
    std::size_t size_ = 0;
    std::array<bool, 2> inputs_{};

    Plan() = default;

   public:
    std::span<const Dispatch> steps() const { return {steps_.data(), size_}; }
    bool reads(Image source) const { return inputs_.at(source.index); }
    std::size_t output() const { return steps_.at(size_ - 1).output; }
  };

 private:
  struct Node {
    Operation op;
    Image input, other, mask;
  };
  std::array<Node, Capacity> nodes_{};
  std::size_t size_ = 0;

  void requireImage(Image image) const {
    if (image.index >= size_ + 2) throw std::invalid_argument("Unbound render graph image");
  }

  Image append(Operation op, Image input, Image other, Image mask) {
    if (size_ == Capacity) throw std::length_error("Render graph stage limit exceeded");
    requireImage(input);
    requireImage(other);
    requireImage(mask);
    const Image result{size_ + 2};
    nodes_[size_++] = {op, input, other, mask};
    return result;
  }

 public:
  Image add(Operation op, Image input, std::optional<Image> other = {}) {
    op.validate(other.has_value());
    return append(op, input, other.value_or(input), input);
  }

  Image addMasked(Operation op, Image input, Image other, Image mask) {
    op.validateMasked();
    return append(op, input, other, mask);
  }

  Plan compile(Image result) const {
    requireImage(result);
    if (result.index < 2) throw std::invalid_argument("Render graph needs a computed output");

    // Last consumers double as reachability marks. Unused branches have no
    // storage cost and never trigger source uploads.
    std::array<std::size_t, Capacity + 2> last{};
    last[result.index] = result.index + 1;
    for (auto i = result.index; i >= 2; --i) {
      if (!last[i]) continue;
      const auto& node = nodes_[i - 2];
      for (auto input : {node.input, node.other, node.mask}) {
        if (!last[input.index]) last[input.index] = i;
      }
    }

    Plan plan;
    std::array<std::size_t, Capacity + 2> slot{0, 1};
    std::array<std::size_t, Surfaces> busyUntil{last[0], last[1]};
    plan.inputs_ = {last[0] != 0, last[1] != 0};
    for (std::size_t i = 2; i <= result.index; ++i) {
      if (!last[i]) continue;
      const auto& node = nodes_[i - 2];
      auto free = std::find_if(busyUntil.begin(), busyUntil.end(),
                               [i](auto end) { return end < i; });
      if (free == busyUntil.end()) throw std::length_error("Insufficient render graph surfaces");
      *free = last[i];
      slot[i] = static_cast<std::size_t>(free - busyUntil.begin());
      plan.steps_[plan.size_++] = {
          node.op, slot[node.input.index], slot[node.other.index], slot[i], slot[node.mask.index]};
    }
    return plan;
  }
};

}  // namespace qcut::transitions
