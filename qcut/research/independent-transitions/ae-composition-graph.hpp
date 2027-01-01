#pragma once
#include <span>

#include "ae-shimmer.hpp"
#include "ae-chroma-lens.hpp"
#include "ae-dust.hpp"
#include "ae-curved-plane.hpp"
#include "ae-shutter-card.hpp"
#include "ae-instant-photo.hpp"
#include "ae-bezier-patch.hpp"
#include "ae-orbit.hpp"
#include "ae-animated-window.hpp"
#include "ae-turbulence.hpp"
#include "ae-brightness.hpp"
#include "ae-flicker.hpp"
#include "ae-fixed-axis.hpp"
#include "ae-page-peel.hpp"
#include "ae-fold-sheet.hpp"
#include "ae-droplet.hpp"
#include "ae-print-grain.hpp"
#include "ae-halftone.hpp"
#include "ae-comic-sheet.hpp"
#include "ae-arc-shutter.hpp"
#include "ae-gaussian.hpp"
#include "ae-streak-filter.hpp"
#include "ae-deep-glow.hpp"
#include "ae-shadow-highlights.hpp"
#include "ae-spectral-glow.hpp"
#include "ae-centered-zoom.hpp"
#include "ae-center-wave.hpp"
#include "ae-sway.hpp"
#include "ae-drop-shadow.hpp"
#include "ae-photo-plane.hpp"
#include "ae-inflate.hpp"
#include "ae-fisheye.hpp"
#include "ae-graph-motion.hpp"
#include "ae-media-layer.hpp"
#include "ae-wave.hpp"
#include "ae-wipe.hpp"
#include "ae-light-grade.hpp"
#include "ae-channel-glow.hpp"
#include "ae-signal.hpp"
#include "ae-alpha-dilate.hpp"
#include "ae-soft-glow.hpp"
#include "ae-row-turbulence.hpp"
#include "ae-pan-shutter.hpp"
#include "ae-split-slide.hpp"
#ifdef QCUT_METAL_SLIDE_CHAIN
#include "ae-slide-chain.hpp"
#endif
#include "ae-ring-optics.hpp"
#include "ae-time-prism.hpp"
#include "ae-stretch-shutter.hpp"
#include "ae-halo-glow.hpp"
#include "ae-fading-zoom.hpp"
#include "ae-vat-panels.hpp"
#include "ae-curtain.hpp"
#include "ae-prism.hpp"
#include "ae-spin-prism.hpp"
#include "sampling-rgba8.hpp"
#include "ae-sharpen.hpp"
#include "ae-caustics.hpp"
#include "ae-plate-key.hpp"
#include "ae-vignette.hpp"
#include "ae-optics.hpp"
#include "ae-radiance.hpp"
#include "ae-tilt-shutter.hpp"
#include "ae-circle-bokeh.hpp"
#include "render-graph.hpp"

namespace qcut::transitions::ae {

using TextureUsage = std::array<bool, 16>;

struct MediaGroup {
  std::string base;
  std::vector<MediaLayer> layers;
  bool videoPlate = false;

  void read(MediaArchive& archive, int count, int textures, float aspect,
            std::span<bool> used) {
    checkMedia(count >= 0 && count <= 12);
    for (int i = 0; i < count; ++i) {
      auto layer = MediaLayer::parse(archive, textures);
      if (aspect < layer.minVisible || aspect >= layer.maxVisible) continue;
      if (layer.texture >= 0) used[layer.texture] = true;
      layers.push_back(std::move(layer));
    }
  }

  void initialize(Pixels a, Pixels b, Output out) const {
    if (base == "A" || base == "B") {
      const auto image = base == "A" ? a : b;
      std::copy(image.begin(), image.end(), out.begin());
      return;
    }
    std::fill(out.begin(), out.end(), base == "white" ? 255 : 0);
    if (base == "black") {
      for (std::size_t i = 3; i < out.size(); i += 4) out[i] = 255;
    }
  }
};

class CompositionGraph {
  struct Operation {
    std::size_t index;
    bool masked;
    void validate(bool second) const { checkMedia(second && !masked); }
    void validateMasked() const { checkMedia(masked); }
  };
  using Graph = RenderGraph<Operation, 24, 6>;
  struct Node {
    std::string op, mode;
    Color fill{};
    double start, stop, origin, rate;
    std::optional<CurvedPlane> curve;
    std::optional<Orbit> orbit;
    std::optional<ShutterCard> shutterCard;
    std::optional<BezierPatch> patch;
    std::optional<AnimatedWindow> window;
    MediaGroup group;
    std::optional<Flicker> flicker;
    std::optional<PhotoPlane> plane;
    std::optional<DropShadow> shadow;
    std::optional<TiltShutter> tilt;
    std::optional<PanShutter> pan;
    std::optional<SplitSlide> slide;
    std::optional<Track<2>> focalPath;
    std::optional<StretchShutter> stretch;
    std::optional<RowTurbulence> rowNoise;
    std::optional<PagePeel> peel;
    std::optional<FoldSheet> fold;
    std::optional<ArcShutter> arc;
    std::optional<LightGrade> grade;
    std::optional<SignalFilter> signal;
    std::optional<VatPanels> panels;
    std::optional<Radiance> radiance;
    std::optional<Wipe> wipe;
    std::optional<Caustics> caustics;
    std::optional<Sway> sway;
    PlateKey key;
    std::optional<ChromaKey> chroma;
    Vignette vignette;
    AnimatedValue amount, vertical, redScale;
    float region = .5f, light = 1, dark = 0;
    float aperture = 0, center = 0;
    int minimum = 0, maximum = 0;
    float strength = 1, dither = 0;
    float complexity = 1;
    bool pinEdges = false;
    bool verticalAxis = true;
    float smoothing = 0;
    float quality = 1, threshold = .64f, radius = 288;
    BlendMode blend = BlendMode::Normal;
    bool alpha = false, invert = false, incomingHalo = false;
  };
  std::vector<Node> nodes_;
  std::optional<ApertureShadows> shadows_;
  WarpUV warpUV_;
  std::optional<Graph::Plan> plan_;
  std::array<std::vector<std::uint8_t>, Graph::surfaces> frames_;
  std::vector<std::uint8_t> crop_, scratch_;
  WaveEffect wave_;
  HaloGlow halo_;
  std::optional<Curtain> curtain_;
  ComicSheet comic_;
  std::optional<std::vector<std::uint8_t>> history_;
  double historyTime_ = -1;
  std::optional<InstantPhoto> photo_;
  DeepGlow glow_;
  ChannelGlow channelGlow_;
  SpectralGlow spectral_;

  // A run of full-frame images occupies the same projected quad, one at a time.
  static bool singleOverlay(const MediaGroup& group) {
    if (group.layers.size() == 1) return group.layers.front().frameOverlay();
    double previousStop = 0;
    for (const auto& layer : group.layers) {
      if (!layer.fullFrameImage() || layer.start < previousStop || layer.stop <= layer.start) return false;
      previousStop = layer.stop;
    }
    return !group.layers.empty();
  }

  // A transformed image and its normal over are one render pass. Referencing the
  // original group elsewhere still requires an independently quantized surface.
  static bool canDrawOver(const Node& plate, const Node& mix) {
    return plate.op == "layers" && plate.group.base == "clear" &&
           singleOverlay(plate.group) &&
           plate.start <= mix.start && plate.stop >= mix.stop &&
           plate.origin == mix.origin && plate.rate == mix.rate &&
           mix.blend == BlendMode::Normal && mix.mode == "none" &&
           !mix.amount.animated() && mix.amount.value(0) == 1;
  }

  static void expose(const Sampler& image, const Sampler& size, Pixels back, Output target,
                     float amount, bool clip) {
    const float gain = std::exp2(amount / 2.2f);
    const bool resized = image.width != size.width || image.height != size.height;
    parallelPass(image, target, [&](float x, float y, std::size_t i) {
      auto pixel = resized ? rgba8::sampleBytesXY(size, back, x * size.width / image.width,
                                                y * size.height / image.height)
                           : readColor(back, i);
      const float limit = clip ? pixel[3] : 255.f;
      for (int c = 0; c < 3; ++c) pixel[c] = std::min(limit, pixel[c] * gain);
      return pixel;
    });
  }

  static void blend(const Sampler& image, const Node& node, Pixels back, Pixels front,
                    Pixels mask, Output out, double time) {
    const float weight = node.amount.at(time);
    parallelPass(image, out, [&](float, float, std::size_t offset) {
      float factor = weight;
      if (!mask.empty()) {
        const auto p = readColor(mask, offset);
        const float v = (node.alpha ? p[3] : .299f * p[0] + .587f * p[1] + .114f * p[2]) / 255;
        factor *= node.invert ? 1 - v : v;
      }
      return composite(readColor(back, offset), readColor(front, offset), factor, node.blend);
    });
  }

 public:
  void readExtensions(MediaArchive& archive) {
    if (!archive.hasNextTexture()) return;
    if (archive.supportsWarpUV()) {
      const auto op = archive.preset() == "ae-wave-blur" ? "inflate" : "fisheye";
      checkMedia(std::any_of(nodes_.begin(), nodes_.end(),
                             [&](const Node& node) { return node.op == op; }));
      warpUV_ = archive.readWarpUV();
      return;
    }
    readShadows(archive);
  }

  void readShadows(MediaArchive& archive) {
    if (!archive.hasNextTexture()) return;
    for (const auto& node : nodes_) {
      if ((node.op == "circle-bokeh" || node.op == "adaptive-bokeh") && node.dark > 0) {
        shadows_.emplace(archive);
        return;
      }
    }
  }

  void read(MediaArchive& archive, int count, int textures, float aspect,
            std::span<bool> used) {
    checkMedia(count > 0 && count <= 24);
    Graph graph;
    std::optional<Graph> fused;
    auto output = Graph::a;
    // The original seven-node calendar pack omitted the incoming glow before the crossfade.
    struct Stage { std::string_view op; std::size_t back, front; };
    constexpr std::array<Stage, 7> calendar{{
      {"layers", 0, 1}, {"blend", 2, 0}, {"blend", 3, 1}, {"layers", 0, 1},
      {"layers", 0, 1}, {"window", 5, 6}, {"blend", 4, 7}
    }};
    bool legacyCalendar = count == int(calendar.size()) && textures == 1 &&
                          archive.preset() == "ae-calendar-jump" &&
                          archive.version() == "230bb8896617ba896f61189ed406af3e";
    int layers = 0;
    for (int i = 0; i < count; ++i) {
      auto& node = nodes_.emplace_back();
      Graph::Image a, b;
      int matte;
      archive.record(node.op, a.index, b.index, matte, node.start, node.stop, node.origin, node.rate);
      checkMedia(matte >= -1 && node.start >= 0 && node.stop >= node.start && node.stop <= 60 &&
                 std::abs(node.origin) <= 60 && std::abs(node.rate) <= 32);
      bool masked = false, direct = false;
      if (node.op == "layers") {
        int n;
        auto& base = node.group.base;
        archive.record(base, n);
        checkMedia(base == "clear" || base == "white" || base == "black" || base == "A" || base == "B");
        node.group.read(archive, n, textures, aspect, used);
        layers += n;
        checkMedia(layers <= 64);
      } else if (node.op == "fill") {
        checkMedia(a.index == b.index);
        archive.record(node.fill[0], node.fill[1], node.fill[2], node.alpha);
        for (float c : node.fill) checkMedia(c >= 0 && c <= 255);
      } else if (node.op == "fisheye") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -1, 1, true);
      } else if (node.op == "inflate") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "gamma-blur-xy" || node.op == "uniform-bulge") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, node.op == "gamma-blur-xy" ? 64 : 1);
      } else if (node.op == "legacy-gaussian") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 100);
      } else if (node.op == "edge-bow") {
        checkMedia(a.index == b.index);
        archive.record(node.invert);
        node.amount.read(archive, -.3, .3, true);
      } else if (node.op == "time-prism") {
        node.group.read(archive, 5, textures, aspect, used);
        checkMedia(node.group.layers.size() == 5);
        for (const auto& layer : node.group.layers) checkMedia(layer.source == "image");
        layers += 5;
        checkMedia(layers <= 64);
      } else if (node.op == "sequence-glint" || node.op == "ring-wave") {
        if (node.op == "ring-wave") checkMedia(a.index == b.index);
        node.group.read(archive, 1, textures, aspect, used);
        checkMedia(node.group.layers.size() == 1 && node.group.layers.front().source == "image");
        checkMedia(++layers <= 64);
        node.amount.read(archive, 0, 5, true);
      } else if (node.op == "glint") {
        masked = true;
        node.amount.read(archive, 0, 5, true);
      } else if (node.op == "arch" || node.op == "bulge") {
        checkMedia(a.index == b.index);
        node.curve.emplace().read(archive, node.op == "bulge");
      } else if (node.op == "orbit") {
        node.orbit.emplace().read(archive);
      } else if (node.op == "shutter-card") {
        checkMedia(a.index == b.index);
        node.shutterCard.emplace().read(archive);
      } else if (node.op == "bezier-patch" || node.op == "bezier-stack") {
        checkMedia(a.index == b.index);
        node.patch.emplace().read(archive, node.op == "bezier-stack");
      } else if (node.op == "photo-plane") {
        node.plane.emplace().read(archive, aspect);
      } else if (node.op == "drop-shadow") {
        checkMedia(a.index == b.index);
        node.shadow.emplace().read(archive);
      } else if (node.op == "caustics") {
        node.caustics.emplace().read(archive);
      } else if (node.op == "linear-wipe" || node.op == "circle-wipe") {
        node.wipe.emplace().read(archive, node.op == "circle-wipe");
      } else if (node.op == "spin-prism") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, .25);
      } else if (node.op == "radial-prism" || node.op == "fixed-radial-prism") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 4);
      } else if (node.op == "rgb-offset") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -1, 1);
        node.vertical.read(archive, -1, 1);
      } else if (node.op == "luma-cut") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 255);
      } else if (node.op == "unsharp") {
        archive.record(node.radius, node.quality);
        checkMedia(a.index == b.index && node.radius >= 0 && node.radius <= 1 &&
                   node.quality >= 0 && node.quality <= 1);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "radiance") {
        checkMedia(a.index == b.index);
        node.radiance.emplace().read(archive);
      } else if (node.op == "premultiply") {
        checkMedia(a.index == b.index);
      } else if (node.op == "channel-glow" || node.op == "wide-channel-glow") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
        node.vertical.read(archive, 0, 1);
      } else if (node.op == "dilate-alpha") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 60, true);
      } else if (node.op == "soft-glow") {
        checkMedia(a.index == b.index);
        archive.record(node.threshold, node.radius);
        checkMedia(node.threshold >= 0 && node.threshold < 1 &&
                   node.radius >= 20 && node.radius <= 500);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "signal-filter" || node.op == "analog-signal" ||
                 node.op == "hue-signal") {
        checkMedia(a.index == b.index);
        node.signal.emplace().read(archive, node.op);
      } else if (node.op == "light-grade") {
        checkMedia(a.index == b.index);
        node.grade.emplace().read(archive);
      } else if (node.op == "row-turbulence") {
        checkMedia(a.index == b.index);
        node.rowNoise.emplace().read(archive);
      } else if (node.op == "vat-curtain") {
        checkMedia(!curtain_);
        curtain_.emplace().read(archive);
      } else if (node.op == "vat-panels") {
        node.panels.emplace().read(archive);
      } else if (node.op == "fading-zoom") {
        archive.record(node.strength);
        checkMedia(a.index == b.index && node.strength >= .01f && node.strength <= 1);
        node.amount.read(archive, 0, 1, true);
      } else if (node.op == "halo-glow") {
        archive.record(node.threshold, node.radius);
        checkMedia(a.index == b.index && node.threshold >= 0 && node.threshold <= .999f &&
                   node.radius >= .001f && node.radius <= 1);
        node.amount.read(archive, 0, 1);
        node.vertical.read(archive, 0, 1);
      } else if (node.op == "split-slide") {
        node.slide.emplace().read(archive);
      } else if (node.op == "moving-lens" || node.op == "moving-zoom") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, node.op == "moving-lens" ? 150 : 1);
        node.focalPath.emplace(readSpatialPath(archive, 1));
      } else if (node.op == "ring-prism") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
        node.vertical.read(archive, 1, 2);
      } else if (node.op == "stretch-shutter" || node.op == "variable-stretch") {
        checkMedia(a.index == b.index);
        node.stretch.emplace().read(archive);
        if (node.op == "variable-stretch") node.amount.read(archive, 0, 1);
      } else if (node.op == "pan-shutter") {
        checkMedia(a.index == b.index);
        node.pan.emplace().read(archive);
      } else if (node.op == "tilt-shutter" || node.op == "placed-tilt") {
        checkMedia(a.index == b.index);
        node.tilt.emplace().read(archive, node.op == "placed-tilt");
      } else if (node.op == "circle-bokeh" || node.op == "adaptive-bokeh") {
        archive.record(node.quality, node.region, node.light, node.dark);
        checkMedia(a.index == b.index && node.quality >= 0 && node.quality <= 1 &&
                   node.region >= 0 && node.region <= 1 && node.light >= 0 && node.light <= 6 &&
                   node.dark >= 0 && node.dark <= 4);
        node.amount.read(archive, 0, 79);
      } else if (node.op == "channel-shake") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 8);
        node.vertical.read(archive, 0, 100);
        node.redScale.read(archive, 0, 8);
      } else if (node.op == "converging-lens") {
        checkMedia(a.index == b.index);
        archive.record(node.strength);
        checkMedia(node.strength >= 1 && node.strength <= 1000);
        node.amount.read(archive, -100, 100);
      } else if (node.op == "barrel-lens" || node.op == "pincushion-lens") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, node.op == "pincushion-lens" ? 150 : 162);
      } else if (node.op == "sweep-blur") {
        archive.record(node.quality);
        checkMedia(a.index == b.index && node.quality >= 0 && node.quality <= 1);
        node.amount.read(archive, 0, 200, true);
        node.vertical.read(archive, -36000, 36000, true);
      } else if (node.op == "axis-blur" || node.op == "gaussian-blur" || node.op == "directional-blur") {
        archive.record(node.strength, node.quality, node.dither, node.verticalAxis);
        checkMedia(node.op != "gaussian-blur" || !node.verticalAxis);
        checkMedia(a.index == b.index && node.quality >= 0 && node.quality <= 1 &&
                   node.strength >= 0 && node.strength <= 1 && node.dither >= 0 && node.dither <= 1);
        node.amount.read(archive, 0, 200);
      } else if (node.op == "exposure" || node.op == "adjustment-exposure" || node.op == "clip-exposure") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -10, 10);
      } else if (node.op == "pin-left") {
        node.amount.read(archive, -16, .999);
        node.vertical.read(archive, -16, .999);
      } else if (node.op == "window") {
        node.window.emplace().read(archive);
        // Image slots 0 and 1 are the two source clips.
        if (b.index >= 2 && b.index - 2 < std::size_t(i)) {
          auto& input = nodes_[b.index - 2];
          const auto& source = input.op;
          auto& group = input.group;
          if (source == "layers" && group.base == "clear" && group.layers.size() == 1 &&
              group.layers.front().source == "image" && group.layers.front().video) {
            group.videoPlate = true;
            node.window->videoPlate = true;
          }
          node.window->softKey = source == "soft-key";
          node.window->inflatedPlate = source == "inflate";
        }
      } else if (node.op == "blend") {
        std::string mode;
        archive.record(mode, node.mode);
        node.blend = parseBlend(mode);
        checkMedia(node.mode == "none" || node.mode == "alpha" || node.mode == "luma" ||
                   node.mode == "inverse-alpha" || node.mode == "inverse-luma");
        masked = node.mode != "none";
        node.alpha = node.mode.ends_with("alpha");
        node.invert = node.mode.starts_with("inverse-");
        node.amount.read(archive, 0, 1);
        if (b.index >= 2 && b.index - 2 < std::size_t(i) && canDrawOver(nodes_[b.index - 2], node)) {
          node.group = nodes_[b.index - 2].group;
          node.group.base = "A";
          if (node.group.layers.size() > 1) {
            for (auto& layer : node.group.layers) layer.projectedSequence = true;
          }
          node.op = "layers";
          direct = true;
          if (!fused) fused = graph;
        }
      } else if (node.op == "flicker") {
        checkMedia(a.index == b.index);
        node.flicker.emplace().read(archive);
      } else if (node.op == "bridge-backing" || node.op == "tone" ||
                 node.op == "flip-x" || node.op == "negative") {
        checkMedia(a.index == b.index);
      } else if (node.op == "vignette") {
        auto& v = node.vignette;
        archive.record(v.tint[0], v.tint[1], v.tint[2], v.midpoint, v.rounding, v.feather);
        for (auto c : v.tint) checkMedia(c >= 0 && c <= 255);
        checkMedia(a.index == b.index && v.midpoint >= 0 && v.midpoint <= 1 &&
                   v.rounding >= 0 && v.rounding <= 1 && v.feather >= 0 && v.feather <= 1);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "soft-key") {
        auto& key = node.key;
        archive.record(key.lower, key.upper, key.edge, key.intensity);
        checkMedia(a.index == b.index && key.lower >= 0 && key.upper > key.lower && key.upper <= 1 &&
                   key.edge > 0 && key.edge <= 1 && key.intensity >= 0 && key.intensity <= 1);
      } else if (node.op == "chroma-key") {
        Color color{};
        bool first;
        archive.record(color[0], color[1], color[2], node.threshold, node.smoothing, first);
        for (auto c : color) checkMedia(c >= 0 && c <= 255);
        checkMedia(a.index == b.index && node.threshold >= 0 && node.threshold <= 1 &&
                   node.smoothing >= 0 && node.smoothing <= 1);
        node.chroma.emplace(ChromaKey::Sample(color), node.threshold, first);
      } else if (node.op == "neutral-key" || node.op == "smooth-neutral-key") {
        checkMedia(a.index == b.index);
        archive.record(node.invert);
        if (node.op == "smooth-neutral-key") {
          node.op = "neutral-key";
          archive.record(node.smoothing);
          checkMedia(node.smoothing >= 0 && node.smoothing <= 1);
        }
      } else if (node.op == "offset-zoom") {
        archive.record(node.center);
        checkMedia(a.index == b.index && node.center >= -1 && node.center <= 2);
        node.amount.read(archive, -1.25, 1.25);
      } else if (node.op == "centered-zoom") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1.25);
        node.vertical.read(archive, -1, 2);
      } else if (node.op == "zoom-blur") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "straight-add") {
        node.amount.read(archive, 0, 1);
      } else if (node.op == "fold-sheet") {
        node.fold.emplace().read(archive);
      } else if (node.op == "sheet-bulge") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -25, 25);
      } else if (node.op == "page-peel") {
        node.peel.emplace().read(archive);
      } else if (node.op == "arc-shutter") {
        checkMedia(a.index == b.index);
        node.arc.emplace().read(archive);
      } else if (node.op == "stepped-blur") {
        archive.record(node.verticalAxis, node.strength);
        checkMedia(a.index == b.index && node.strength >= 0 && node.strength <= 32);
        node.amount.read(archive, 0, 256);
      } else if (node.op == "fixed-slide") {
        archive.record(node.verticalAxis, node.maximum, node.aperture, node.center);
        checkMedia(a.index == b.index && node.maximum >= 2 && node.maximum <= 256 &&
                   node.aperture >= 0 && node.aperture <= 2 && std::abs(node.center) <= 1);
        node.amount.read(archive, -16, 16);
        node.vertical.read(archive, -16, 16);
      } else if (node.op == "shutter-x") {
        archive.record(node.aperture, node.center, node.minimum, node.maximum);
        checkMedia(a.index == b.index && node.minimum >= 2 && node.minimum <= node.maximum &&
                   node.maximum <= 256 && node.aperture >= 0 && node.aperture <= 2 &&
                   std::abs(node.center) <= 1);
        node.amount.read(archive, -16, 16);
        node.vertical.read(archive, -16, 16);
      } else if (node.op == "spectral-glow") {
        archive.record(node.maximum, node.quality);
        checkMedia(a.index == b.index && node.maximum >= 0 && node.maximum <= 100 &&
                   node.quality >= .05f && node.quality <= 1);
        node.amount.read(archive, 0, 4);
        node.vertical.read(archive, 0, 1);
      } else if (node.op == "center-wave") {
        archive.record(node.radius, node.strength, node.center);
        checkMedia(a.index == b.index && node.radius >= 1 && node.radius <= 8192 &&
                   std::abs(node.strength) <= 100 && std::abs(node.center) <= 1);
        node.amount.read(archive, -100, 100);
      } else if (node.op == "sway") {
        checkMedia(a.index == b.index);
        node.sway.emplace().read(archive);
      } else if (node.op == "shadow-highlights") {
        archive.record(node.dark, node.light);
        checkMedia(a.index == b.index && std::abs(node.dark) <= 1 && std::abs(node.light) <= 1);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "gamma-blur") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 256);
      } else if (node.op == "dust-disperse") {
        node.amount.read(archive, 0, 1);
      } else if (node.op == "graded-tone" || node.op == "harmonic-shake" ||
                 node.op == "chroma-lens") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "animated-glow") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 8);
        node.vertical.read(archive, 0, 2000);
      } else if (node.op == "glow") {
        archive.record(node.quality, node.threshold, node.radius);
        checkMedia(node.threshold >= 0 && node.threshold <= 1 && node.radius >= 0 && node.radius <= 2000);
        checkMedia(a.index == b.index && node.quality >= .5f && node.quality <= 1);
        node.amount.read(archive, 0, 8);
      } else if (node.op == "brightness" || node.op == "saturation") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, -1, 1);
      } else if (node.op == "turbulence" || node.op == "fractal-turbulence") {
        archive.record(node.radius, node.quality, node.invert);
        if (node.op == "fractal-turbulence") {
          archive.record(node.complexity, node.pinEdges);
          checkMedia(node.complexity >= 1 && node.complexity <= 10);
        }
        checkMedia(a.index == b.index && node.radius >= 1 && node.radius <= 8 &&
                   node.quality >= .25f && node.quality <= 1);
        node.amount.read(archive, 0, 1);
        node.vertical.read(archive, -36000, 36000);
      } else if (node.op == "print-grain") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 1);
      } else if (node.op == "print-dots") {
        archive.record(node.radius, node.center, node.smoothing, node.invert, node.quality);
        checkMedia(a.index == b.index && node.radius >= 1 && node.radius <= 2048 &&
                   std::abs(node.center) <= 360 && node.smoothing >= 0 && node.smoothing <= 1 &&
                   node.quality >= .1f && node.quality <= 1);
      } else if (node.op == "aperture") {
        checkMedia(a.index == b.index);
        node.amount.read(archive, 0, 500);
        node.vertical.read(archive, -100, 100);
      } else if (node.op == "water-offset") {
        archive.record(node.strength);
        checkMedia(std::abs(node.strength) <= 1);
      } else if (node.op == "displace") {
        node.amount.read(archive, -2, 2);
        node.vertical.read(archive, -2, 2);
      } else if (node.op == "instant-photo") {
        checkMedia(!photo_);
        photo_.emplace();
      } else if (node.op == "trail-over") {
        history_.emplace();
      } else if (node.op != "straight-mix" && node.op != "comic-sheet") {
        checkMedia(node.op == "wave");
        archive.record(node.mode);
        checkMedia(node.mode == "water" || node.mode == "fire" || node.mode == "smoke" ||
                   node.mode == "caustics");
        masked = true;
      }
      if (legacyCalendar) {
        const auto& stage = calendar[i];
        legacyCalendar = node.op == stage.op && a.index == stage.back && b.index == stage.front &&
                         matte == -1 && node.start == 0 && node.stop == 60 && node.origin == 0 &&
                         node.rate == 1 && node.blend == BlendMode::Normal;
      }
      const Operation op{nodes_.size() - 1, masked};
      const auto append = [&](Graph& target, Graph::Image front) {
        return matte < 0 ? target.add(op, a, front)
                         : target.addMasked(op, a, front, {std::size_t(matte)});
      };
      output = append(graph, b);
      if (fused) append(*fused, direct ? a : b);
    }
    if (legacyCalendar && layers == 6 && nodes_[0].group.base == "white" &&
        nodes_[3].group.base == "clear" && nodes_[4].group.base == "clear") {
      const auto keys = nodes_[2].amount.segments();
      nodes_[2].incomingHalo = keys.size() == 1 && keys[0].start == 1.333333 &&
                               keys[0].end == 1.666667 && keys[0].from[0] == 0 &&
                               keys[0].to[0] == 1 && !keys[0].hold;
    }
    if (nodes_.back().op == "print-grain" &&
        std::any_of(nodes_.begin(), nodes_.end(), [](const Node& n) { return n.op == "print-dots"; })) {
      for (auto& node : nodes_) {
        if (node.window) node.window->printSurface = true;
      }
    }
    plan_ = graph.compile(output);
    checkMedia(plan_->steps().size() == nodes_.size());
    // Validate all original dependencies before pruning redundant plate draws.
    if (fused) plan_ = fused->compile(output);
  }

#ifdef QCUT_METAL_SLIDE_CHAIN
  template<class Fetch>
  bool renderSlide(const Sampler& image, Pixels a, Pixels b, Output out, double time, Fetch fetch) const {
    return SlideChain::tryRender(nodes_, plan_->steps(), image, a, b, out, time, fetch);
  }
#endif

  template<class Draw, class DrawField>
  void render(const Sampler& image, Pixels a, Pixels b, Output out, double time, Draw draw, DrawField drawField,
              Pixels originalA, Pixels originalB, double previousTime) {
    std::array<Pixels, Graph::surfaces> inputs{a, b};
    const auto steps = plan_->steps();
    for (const auto& step : steps) {
      const auto& node = nodes_[step.op.index];
      const Pixels back = inputs[step.input], front = inputs[step.other];
      const Pixels mask = step.op.masked ? inputs[step.mask] : Pixels{};
      Output target = out;
      // An earlier stage may reuse the final slot. Only the last one writes to the caller.
      if (&step != &steps.back()) {
        auto& buffer = frames_[step.output];
        buffer.resize(out.size());
        target = buffer;
      }
      const double local = (time - node.origin) * node.rate;
      // Texture windows include their end. The adjustment producing that texture
      // already stopped, leaving the bridge backing visible for this exact tick.
      const bool atStop = std::abs(time - node.stop) < 1e-10;
      if (node.window && node.window->bridgeAtStop && atStop) {
        std::copy(back.begin(), back.end(), target.begin());
        scratch_.resize(target.size());
        AEInputs::drawBacking(originalA, originalB, scratch_);
        node.window->draw(image, scratch_, target, local, crop_, scratch_, true);
      } else if (node.op == "adjustment-exposure" && atStop) {
        AEInputs::drawBacking(originalA, originalB, target);
      } else if (node.fold) {
        if (time < node.start || time >= node.stop) {
          std::fill(target.begin(), target.end(), 0);
        } else {
          node.fold->draw(image, back, front, target, local, crop_, scratch_);
        }
      } else if (node.op == "sheet-bulge" && time >= node.start && time < node.stop) {
        bulgeSheet(image, back, target, node.amount.at(local));
      } else if (node.pan || node.stretch) {
        if (time < node.start || time >= node.stop) {
          std::fill(target.begin(), target.end(), 0);
        } else if (node.pan) {
          node.pan->draw(image, back, target, local);
        } else {
          node.stretch->draw(image, back, target, local,
                             node.op == "variable-stretch" ? node.amount.at(local) : node.stretch->aperture);
        }
      } else if (node.tilt) {
        if (time < node.start || (time > node.stop && !atStop)) {
          std::fill(target.begin(), target.end(), 0);
        } else {
          // The outgoing plane holds its last exposure for the inclusive handoff tick.
          const double pose = atStop ? (previousTime - node.origin) * node.rate : local;
          node.tilt->draw(image, back, target, pose, scratch_);
        }
      } else if (time < node.start || time >= node.stop) {
        std::copy(back.begin(), back.end(), target.begin());
      } else if (node.slide) {
        node.slide->draw(image, back, front, target, local, scratch_);
      } else if (node.focalPath) {
        const auto p = node.focalPath->at(local).value();
        const UV center{float(p[0]), 1 - float(p[1])};
        if (node.op == "moving-lens")
          radialLens(image, back, target, node.amount.at(local), true, scratch_, center);
        else
          movingZoom(image, back, target, center, node.amount.at(local));
      } else if (node.op == "time-prism") {
        TimePrism::draw(image, back, front, target, local, node.group.layers, drawField);
      } else if (node.op == "ring-prism") {
        ringPrism(image, back, target, node.vertical.at(local), node.amount.at(local));
      } else if (node.op == "ring-wave") {
        const Sampler sequence(300, 533);
        scratch_.resize(sequence.width * sequence.height * 4);
        drawField(node.group.layers.front(), local, sequence, scratch_);
        ringWave(image, back, sequence, scratch_, target, node.amount.at(local));
      } else if (node.op == "fading-zoom") {
        fadingZoom(image, back, target, node.amount.at(local), node.strength);
      } else if (node.op == "halo-glow") {
        halo_.draw(image, back, target, node.amount.at(local), node.threshold, node.radius,
                   node.vertical.at(local));
      } else if (node.op == "gamma-blur-xy") {
        gammaBlur(image, back, target, int(node.amount.at(local)), scratch_);
      } else if (node.op == "uniform-bulge") {
        uniformBulge(image, back, target, node.amount.at(local));
      } else if (node.op == "legacy-gaussian") {
        GaussianBlur::fullResolution(image, back, target, node.amount.at(local), scratch_);
      } else if (node.op == "edge-bow") {
        Shimmer::bow(image, back, target, node.amount.at(local), node.invert);
      } else if (node.op == "glint") {
        Shimmer::refract(image, back, front, mask, target, node.amount.at(local), image);
      } else if (node.op == "sequence-glint") {
        // The displacement pass reads a fixed square texture before downsampling to the viewport.
        const Sampler fieldSize(720, 720);
        scratch_.resize(fieldSize.width * fieldSize.height * 4);
        drawField(node.group.layers.front(), local, fieldSize, scratch_);
        Shimmer::refract<Shimmer::Height::Sequence>(
            image, back, scratch_, front, target, node.amount.at(local), fieldSize);
      } else if (node.curve) {
        node.curve->draw(image, back, target, local, crop_, scratch_);
      } else if (node.orbit) {
        node.orbit->draw(image, back, front, target, local);
      } else if (node.shutterCard) {
        node.shutterCard->draw(image, back, target, local, crop_, scratch_);
      } else if (node.patch) {
        node.patch->draw(image, back, target, local);
      } else if (node.peel) {
        node.peel->draw(image, back, front, target, local);
      } else if (node.arc) {
        node.arc->draw(image, back, target, local);
      } else if (node.op == "channel-glow" || node.op == "wide-channel-glow") {
        const auto kernel = node.op == "wide-channel-glow" ? ChannelGlow::Profile::Wide
                                                           : ChannelGlow::Profile::Compact;
        channelGlow_.add(image, back, target, node.vertical.at(local), node.amount.at(local), kernel);
      } else if (node.op == "bridge-backing") {
        AEInputs::drawBacking(originalA, originalB, target);
      } else if (node.op == "dilate-alpha") {
        dilateAlpha(image, back, target, node.amount.at(local), scratch_);
      } else if (node.op == "soft-glow") {
        softGlow(image, back, target, node.threshold, node.amount.at(local), node.radius, crop_, scratch_);
      } else if (node.signal) {
        node.signal->draw(image, back, target, local, scratch_);
      } else if (node.grade) {
        node.grade->draw(image, back, target, local);
      } else if (node.rowNoise) {
        node.rowNoise->draw(image, back, target, local);
      } else if (node.op == "vat-curtain") {
        curtain_->draw(image, back, front, target, local);
      } else if (node.panels) {
        node.panels->draw(image, back, front, target, local, scratch_);
      } else if (node.op == "premultiply") {
        parallelPass(image, target, [&](float, float, std::size_t i) {
          auto pixel = readColor(back, i);
          for (int c = 0; c < 3; ++c) pixel[c] *= pixel[3] / 255;
          return pixel;
        });
      } else if (node.op == "fill") {
        parallelPass(image, target, [&](float, float, std::size_t pos) {
          const float alpha = node.alpha ? back[pos + 3] : 255;
          const float k = alpha / 255;
          return Color{node.fill[0] * k, node.fill[1] * k, node.fill[2] * k, alpha};
        });
      } else if (node.op == "fisheye") {
        fisheye(image, back, target, node.amount.at(local), warpUV_);
      } else if (node.op == "inflate") {
        Inflate::draw(image, back, target, node.amount.at(local), warpUV_);
      } else if (node.plane) {
        node.plane->draw(image, back, front, target, local);
      } else if (node.shadow) {
        node.shadow->draw(image, back, target, crop_, scratch_);
      } else if (node.op == "pin-left") {
        const float top = node.amount.at(local), bottom = node.vertical.at(local);
        parallelPass(image, target, [&](float x, float y, std::size_t index) {
          const float v = y / image.height;
          const float left = std::lerp(top, bottom, v);
          // Invert a trapezoid whose right edge remains anchored at x = 1.
          const UV uv{(x / image.width - left) / (1 - left), v * (1 - bottom) / (1 - left)};
          if (!uv.inside()) return readColor(back, index);
          return normal(readColor(back, index), texture(image, front, uv));
        });
      } else if (node.op == "spin-prism") {
        const SpinPrism prism(node.amount.value(local));
        const auto& last = nodes_[steps.back().op.index];
        // A terminal exposure samples the reduced plate before RGBA8 rounding.
        if (&step + 1 == &steps.back() && steps.back().input == step.output &&
            last.op == "exposure" && time >= last.start && time < last.stop) {
          const auto plate = prism.render(image, back, scratch_);
          const double tick = (time - last.origin) * last.rate;
          expose(image, plate.size, plate.pixels, out, last.amount.at(tick), false);
          break;
        }
        prism.draw(image, back, target, scratch_);
      } else if (node.op == "radial-prism" || node.op == "fixed-radial-prism") {
        RadialPrism prism(node.amount.at(local), 1, node.op == "fixed-radial-prism");
        parallelPass(image, target, [&](float x, float y, std::size_t) {
          return prism.sample(image, back, x, y);
        });
      } else if (node.op == "rgb-offset") {
        const float dx = node.amount.at(local), dy = node.vertical.at(local);
        parallelPass(image, target, [&](float x, float y, std::size_t i) {
          auto result = readColor(back, i);
          const float u = x / image.width, v = y / image.height;
          const float sx = u * (1 - u) * dx, sy = v * (1 - v) * dy;
          const auto r = texture(image, back, {u + sx, v - sy});
          const auto b = texture(image, back, {u - sx, v + sy});
          result[0] = r[0];
          result[2] = b[2];
          result[3] = (r[3] + result[3] + b[3]) / 3;
          return result;
        });
      } else if (node.op == "luma-cut") {
        const float threshold = node.amount.at(local) / 255;
        parallelPass(image, target, [&](float, float, std::size_t i) {
          auto c = readColor(back, i);
          if (!c[3]) return Color{};
          const float r = c[0] / c[3], g = c[1] / c[3], b = c[2] / c[3];
          const float luma = .3f * r + (150.f / 255) * g + (28.5f / 255) * b;
          // Even at zero softness the extraction ramp spans 1e-5 in normalized light.
          const auto ramp = [luma](float edge) {
            return std::clamp((luma - edge) / 1e-5f, 0.f, 1.f);
          };
          const float keep = 1 - ramp(threshold) * (1 - ramp(1));
          return Color{255 * r * keep, 255 * g * keep, 255 * b * keep, c[3] * keep};
        });
      } else if (node.op == "unsharp") {
        std::copy(back.begin(), back.end(), target.begin());
        scratch_.resize(target.size());
        sharpenMatte(image, target, scratch_, node.radius, node.amount.at(local), node.quality);
      } else if (node.radiance) {
        node.radiance->draw(image, back, target, local, scratch_, crop_);
      } else if (node.op == "circle-bokeh" || node.op == "adaptive-bokeh") {
        CircleBokeh bokeh(shadows_ ? &*shadows_ : nullptr);
        const auto drawDisk = node.op == "adaptive-bokeh" ? &CircleBokeh::adaptive : &CircleBokeh::draw;
        (bokeh.*drawDisk)(image, back, target, node.amount.at(local), node.quality,
                          node.region, node.light, node.dark, scratch_, crop_);
      } else if (node.op == "channel-shake") {
        channelShake(image, back, target, local, node.amount.at(local), node.vertical.at(local), node.redScale.at(local));
      } else if (node.op == "converging-lens") {
        convergingLens(image, back, target, node.amount.at(local), node.strength);
      } else if (node.op == "barrel-lens" || node.op == "pincushion-lens") {
        radialLens(image, back, target, node.amount.at(local), node.op == "pincushion-lens", scratch_);
      } else if (node.op == "sweep-blur") {
        const float amount = std::clamp(node.amount.at(local), 0.f, 200.f);
        // The reduced texture still goes through the output camera at zero radius.
        GaussianBlur blur(image, amount, true);
        crop_.resize(blur.size.width * blur.size.height * 4);
        blur.filter(image, back, target, crop_, {}, amount, 1, node.quality, 0,
                    false, false, node.vertical.at(local) * radians);
      } else if (node.op == "axis-blur" || node.op == "gaussian-blur" || node.op == "directional-blur") {
        const float amount = node.amount.at(local);
        if ((amount <= .01f && node.op != "directional-blur") || node.strength == 0) {
          std::copy(back.begin(), back.end(), target.begin());
        } else {
          GaussianBlur blur(image, amount, node.op == "directional-blur");
          crop_.resize(blur.size.width * blur.size.height * 4);
          // A single direction samples the reduced plate directly into the output camera.
          if (node.op == "directional-blur" && node.strength == 1 &&
              node.quality == .5f && node.dither == 0) {
            directionalStreak(image, back, target, node.amount.value(local), node.verticalAxis,
                              blur.size, crop_);
          } else {
            scratch_.resize(crop_.size());
            blur.filter(image, back, target, crop_, scratch_, amount, node.strength,
                        node.quality, node.dither, node.verticalAxis, node.op == "gaussian-blur");
          }
        }
      } else if (node.flicker) {
        node.flicker->apply(image, back, target, local);
      } else if (node.caustics) {
        node.caustics->apply(image, back, front, target, local);
      } else if (node.wipe) {
        node.wipe->apply(image, back, front, target, local);
      } else if (node.op == "exposure" || node.op == "adjustment-exposure" || node.op == "clip-exposure") {
        expose(image, image, back, target, node.amount.at(local), node.op == "clip-exposure");
      } else if (node.window) {
        std::copy(back.begin(), back.end(), target.begin());
        node.window->draw(image, front, target, local, crop_, scratch_);
      } else if (node.op == "blend") {
        Pixels incoming = front;
        // Only the falling side of the 0 → 3 → 0 glow overlaps the visible incoming clip.
        if (node.incomingHalo && local > 1.333333 && local < 1.666667) {
          const float amount = 3 * (1 - MediaLayer::ramp(local, 1.166667, 1.666667, MediaLayer::linear));
          scratch_.resize(target.size());
          halo_.draw(image, front, scratch_, amount, .4f, .1f, 0, true);
          incoming = scratch_;
        }
        blend(image, node, back, incoming, mask, target, local);
      } else if (node.op == "turbulence" || node.op == "fractal-turbulence") {
        Turbulence effect{node.amount.at(local), std::abs(node.vertical.at(local)) / 90,
                          node.radius, node.quality, node.invert, node.complexity, node.pinEdges};
        effect.draw(image, back, target, scratch_);
      } else if (node.op == "brightness") {
        adjustBrightness(image, back, target, node.amount.at(local));
      } else if (node.op == "vignette") {
        node.vignette.apply(image, back, target, node.amount.at(local));
      } else if (node.op == "saturation") {
        const float amount = node.amount.at(local);
        parallelPass(image, target, [&](float, float, std::size_t i) {
          auto p = readColor(back, i);
          const float grey = p[0] * .20854f + p[1] * .702086f + p[2] * .089374f;
          for (int c = 0; c < 3; ++c) p[c] += amount * (p[c] - grey);
          return p;
        });
      } else if (node.op == "flip-x") {
        parallelPass(image, target, [&](float x, float y, std::size_t) {
          return readColor(back, (std::size_t(y) * image.width + image.width - 1 - std::size_t(x)) * 4);
        });
      } else if (node.op == "negative") {
        parallelPass(image, target, [&](float, float, std::size_t i) {
          auto p = readColor(back, i);
          for (int c = 0; c < 3; ++c) p[c] = p[3] - p[c];
          return p;
        });
      } else if (node.op == "tone") {
        parallelPass(image, target, [&](float, float, std::size_t i) {
          const float y = .299f * back[i] + .587f * back[i + 1] + .114f * back[i + 2];
          return Color{y, y, y, 255};
        });
      } else if (node.op == "soft-key") {
        scratch_.resize(target.size());
        node.key.soft(image, back, target, scratch_);
      } else if (node.op == "neutral-key" || node.op == "chroma-key") {
        PlateKey::smoothKey(image, back, target, scratch_, node.invert, node.smoothing,
                            node.chroma ? &*node.chroma : nullptr);
      } else if (node.op == "stepped-blur") {
        FixedAxis::blur(image, node.verticalAxis, node.amount.at(local), node.strength)
            .draw(image, back, target);
      } else if (node.op == "fixed-slide") {
        FixedAxis::shutter(image, node.verticalAxis, node.amount.at(local), node.vertical.at(local),
                           node.center, node.aperture, node.maximum).draw(image, back, target);
      } else if (node.op == "straight-add") {
        const float opacity = node.amount.at(local);
        parallelPass(image, target, [&](float, float, std::size_t index) {
          auto base = readColor(back, index);
          const auto layer = readColor(front, index);
          const float alpha = std::nearbyint(layer[3] * opacity);
          for (int c = 0; c < 3; ++c) {
            const float x = base[c] / (base[3] + .0255f);
            const float y = std::nearbyint(layer[c] * opacity) / (alpha + .0255f);
            base[c] = std::min(1.f, x + y) * alpha + x * base[3] * (1 - alpha / 255);
          }
          base[3] = alpha + base[3] * (1 - alpha / 255);
          return base;
        });
      } else if (node.op == "instant-photo") {
        photo_->draw(image, back, front, target, local, (previousTime - node.origin) * node.rate);
      } else if (node.op == "comic-sheet") {
        comic_.draw(image, back, front, target, local);
      } else if (node.op == "trail-over") {
        // An interrupted render or a seek must not reuse the last rendered frame.
        const bool adjacent = previousTime < time && historyTime_ == previousTime &&
                              history_->size() == back.size();
        const Pixels held = adjacent ? Pixels(*history_) : back;
        parallelPass(image, target, [&](float, float, std::size_t i) {
          return normal(readColor(held, i), readColor(front, i));
        });
      } else if (node.op == "straight-mix") {
        parallelPass(image, target, [&](float, float, std::size_t index) {
          return straightMix(readColor(back, index), readColor(front, index));
        });
      } else if (node.op == "shutter-x") {
        auto shutter = MotionBlur::slide(node.amount.at(local), node.vertical.at(local),
                                         node.aperture, node.center, node.minimum, node.maximum);
        shutter.draw(image, back, target);
      } else if (node.op == "offset-zoom") {
        const float amount = node.amount.at(local);
        const RasterGrid grid(image);
        parallelPass(image, target, [&](float x, float y, std::size_t) {
          const auto uv = grid.seed(std::size_t(x), std::size_t(y), true);
          return zoom(image, back, uv.u, 1 - uv.v, amount, node.center);
        });
      } else if (node.op == "centered-zoom") {
        centeredZoom(image, back, target, node.amount.at(local), node.vertical.at(local));
      } else if (node.op == "zoom-blur") {
        MotionBlur{.zoomAmount = node.amount.at(local)}.draw(image, back, target);
      } else if (node.op == "spectral-glow") {
        spectral_.add(image, back, target, node.vertical.at(local), node.amount.at(local),
                      node.maximum, node.quality);
      } else if (node.op == "center-wave") {
        centerWave(image, back, target, node.amount.at(local), node.radius,
                   node.strength * local + node.center);
      } else if (node.sway) {
        node.sway->draw(image, back, target, local);
      } else if (node.op == "shadow-highlights") {
        shadowHighlights(image, back, target, node.dark, node.light, node.amount.at(local));
      } else if (node.op == "gamma-blur") {
        horizontal(image, back, target, int(node.amount.at(local)), false);
      } else if (node.op == "dust-disperse") {
        Dust::draw(image, back, front, target, node.amount.at(local));
      } else if (node.op == "graded-tone") {
        gradedTone(image, back, target, node.amount.at(local));
      } else if (node.op == "harmonic-shake") {
        harmonicShake(image, back, target, node.amount.at(local), local);
      } else if (node.op == "chroma-lens") {
        chromaLens(image, back, target, node.amount.at(local));
      } else if (node.op == "animated-glow") {
        glow_.apply(image, back, target, node.amount.at(local), 1, 0, node.vertical.at(local));
      } else if (node.op == "glow") {
        glow_.apply(image, back, target, node.amount.at(local), node.quality, node.threshold, node.radius);
      } else if (node.op == "print-grain") {
        PrintGrain::draw(image, back, target, node.amount.at(local));
      } else if (node.op == "print-dots") {
        comicDots(image, back, target, scratch_, node.radius, node.center, node.smoothing,
                  node.invert, node.quality);
      } else if (node.op == "aperture") {
        aperture(image, back, target, node.amount.at(local), node.vertical.at(local));
      } else if (node.op == "water-offset") {
        rippleMap(image, back, front, target, node.strength);
      } else if (node.op == "displace") {
        const auto dx = node.amount.at(local), dy = node.vertical.at(local);
        const RasterGrid grid(image);
        parallelPass(image, target, [&](float x, float y, std::size_t offset) {
          return displace(image, back, readColor(front, offset), x, y, dx, dy, &grid);
        });
      } else if (node.op == "wave") {
        wave_.render(image, back, front, mask, target, local, node.mode);
      } else {
        draw(node.group, back, front, target, local);
      }
      inputs[step.output] = target;
    }
    if (history_) {
      history_->assign(out.begin(), out.end());
      historyTime_ = time;
    }
  }
};

}  // namespace qcut::transitions::ae
