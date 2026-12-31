#pragma once
#include "camera-prism.hpp"
#include "sampling-rgba8.hpp"
#include "camera-scatter.hpp"
#include "camera-poly.hpp"
#include "camera-glitch.hpp"
#include "camera-cards.hpp"
#include "camera-flash.hpp"
#include "camera-puzzle.hpp"
#include "camera-flame.hpp"
#include "camera-collapse.hpp"
#include "camera-blocks.hpp"
#ifdef QCUT_METAL_BOX
#include "camera-grid.hpp"
#include "camera-solids.hpp"
#include "camera-poly-boxes.hpp"
#endif

namespace qcut::transitions::camera {
inline Color lightning(Color a, Color b, float u, float v, float radius, float time,
                       float amplitude) {
  const float x = u - .5f, y = .5f - v;
  const float distance = std::sqrt(x * x + y * y);
  const float d = distance - radius;
  const float matte = smoothStep(-.1f, 0, d);
  auto c = mixColor(b, a, matte);
  if (d > -.15f && d < 0) {
    const float n = latticeNoise(distance * 10 - 5 * time, std::atan2(y, x) * 5);
    const float gain = (1 - matte) * (1 - smoothStep(0, .05f, std::abs(d + n * .1f))) * amplitude;
    for (unsigned i = 0; i < 3; i++) c[i] = std::clamp(c[i] + (.6f + .2f * i) * gain, 0.f, 255.f);
  }
  return c;
}
}  // namespace qcut::transitions::camera

namespace qcut::transitions {
class CameraEffect {
  enum Mode {
    Spring,
    Steps,
    Pivot,
    Roll,
    Orbit,
    Fly,
    Slices,
    Shutters,
    Blinds,
    Voxel,
    Crane,
    Mosaic,
    Blocks,
    Collapse,
    Flame,
    Ripple,
    FilmDrop,
    PhotoFlip,
    PageGlint,
    SawGlitch,
    GlassFlip,
    FlashFall,
    Tunnel,
    Panels,
    Rebuild,
    PolyCube,
    TileRise,
    SpaceCollage,
    ScreenSpin,
    Invalid
  };
  Sampler image_;
  Mode mode_;
  camera::ScatterStream layout_;
  std::size_t flashFrames_;
  camera::GrainTrack grain_;
  camera::TweenClock clock_;
  AEInputs inputs_;
  camera::CollageTrack collage_;
  camera::ScreenSpinTrack spin_;
#ifdef QCUT_METAL_BOX
  depth::OrbitHistory motion_;
  camera::RebuildTrack rebuild_;
  camera::GlassTrack glass_;
  camera::CollapseTrack collapse_;
  camera::VoxelTrack voxel_;
  depth::BoxRaster raster_;
#endif
  std::vector<std::uint8_t> surface_, post_;
  static Mode lookup(std::string_view id) {
    if (id == "camera-spring") return Spring;
    if (id == "camera-steps") return Steps;
    if (id == "camera-pivot") return Pivot;
    if (id == "camera-roll") return Roll;
    if (id == "camera-orbit") return Orbit;
    if (id == "camera-fly") return Fly;
    if (id == "camera-slices") return Slices;
    if (id == "camera-shutters") return Shutters;
    if (id == "camera-blinds") return Blinds;
    if (id == "camera-voxel") return Voxel;
    if (id == "camera-crane") return Crane;
    if (id == "dissolving-cubes") return Mosaic;
    if (id == "camera-blocks") return Blocks;
    if (id == "camera-collapse") return Collapse;
    if (id == "camera-blue-flame") return Flame;
    if (id == "camera-ripple") return Ripple;
    if (id == "camera-film-drop") return FilmDrop;
    if (id == "camera-photo-flip") return PhotoFlip;
    if (id == "camera-page-glint") return PageGlint;
    if (id == "camera-saw-glitch") return SawGlitch;
    if (id == "camera-glass-flip") return GlassFlip;
    if (id == "camera-flash-fall") return FlashFall;
    if (id == "camera-tunnel") return Tunnel;
    if (id == "camera-panel-slice") return Panels;
    if (id == "camera-rebuild") return Rebuild;
    if (id == "camera-poly-cube") return PolyCube;
    if (id == "camera-tile-rise") return TileRise;
    if (id == "camera-space-collage") return SpaceCollage;
    if (id == "camera-screen-spin") return ScreenSpin;
    return Invalid;
  }

  depth::Scene build(Pixels a, Pixels b, double tick, const depth::BoxView& view) const {
    const float ms = tick * .002;
    switch (mode_) {
      case TileRise:
        return camera::tileRise(a, tick * .002, layout_);
      case SpaceCollage:
        return camera::spaceCollage(a, tick * .002, layout_, view);
      case ScreenSpin:
        return camera::screenSpin(a, b, tick * .0025, layout_, view, clock_);
      case PolyCube:
        return camera::polyCube(a, b, ms);
      case Tunnel:
        return camera::tunnel(a, b, tick * .002, clock_);
      case Panels:
        return camera::panelSlice(a, tick / 1e6 * 2000);
      case Rebuild:
        return camera::rebuild(a, tick / 1e6 * 2000);
      case Spring:
        return camera::spring(a, b, tick * .002);
      case Steps:
        return camera::steps(a, b, ms);
      case Pivot:
        return camera::pivot(a, tick * .0008);
      case Roll:
        return camera::roll(a, tick * .002);
      case Orbit:
        return camera::orbit(a, tick / 1e6 * 2000);
      case Fly:
        // Converting progress to float moves some exact 10 ms seeks across the hold.
        return camera::fly(a, tick / 1e6 * 3000);
      case Slices:
        return camera::slices(a, b, tick * .006);
      case Shutters:
        return camera::shutters(a, ms);
      case Blinds:
        return camera::blinds(a, ms);
      case Voxel:
        return camera::voxel(a, ms);
      case Mosaic:
        return camera::mosaic(a, b, tick * .002);
      case Crane:
        return camera::crane(a, tick * .0018);
      case Blocks:
        return camera::blocks(a, b, ms);
      case Collapse:
        return camera::collapse(a, tick * .0018);
      case FilmDrop:
        return camera::filmDrop(a, b, tick * .002);
      case PhotoFlip:
        return camera::photoFlip(a, b, tick * .002);
      case PageGlint:
        return camera::pageGlint(a, b, tick / 1e6 * 1500);
      default:
        throw std::invalid_argument("Unsupported camera effect");
    }
  }

 public:
  CameraEffect(std::size_t w, std::size_t h, std::string_view id,
               std::size_t intervals = 0,
               const camera::ScatterStream& layout = {},
               const camera::TweenClock& clock = {})
      : image_(w, h), mode_(lookup(id)), layout_(layout),
        flashFrames_(intervals >= 2 ? intervals : 48), clock_(clock),
        collage_(intervals), spin_(intervals)
#ifdef QCUT_METAL_BOX
        , motion_(intervals), rebuild_(intervals), glass_(intervals),
          collapse_(intervals), voxel_(intervals)
#endif
  {
    if (mode_ == Invalid) throw std::invalid_argument("Unsupported camera effect");
    if (mode_ == FlashFall) grain_.prepare(flashFrames_, clock_);
    if (layout_.count()) {
      if (mode_ == ScreenSpin) layout_.requireRemaining(96);
      else if (mode_ == TileRise) layout_.requireRemaining(102);
      else if (mode_ == FlashFall) layout_.requireRemaining(grain_.countThrough(flashFrames_ - 1));
      else if (mode_ == SpaceCollage) {
        auto stream = layout_;
        camera::collageRanks(stream);
      } else throw std::invalid_argument("Unsupported camera layout replay");
    }
  }
  static bool usesLayout(std::string_view id) {
    const auto mode = lookup(id);
    return mode == FlashFall || mode == TileRise || mode == SpaceCollage || mode == ScreenSpin;
  }
  static bool supports(std::string_view id) { return lookup(id) != Invalid; }

  void render(Pixels a, Pixels b, Output out, double p) {
    if (ae::copyEndpoint(image_, a, b, out, p)) return;
    const bool opaque = inputs_.prepare(a, b);
    const double tick = std::round(p * 1e6);
    const float ms = tick * .002;
    depth::BoxView view{};
    if (mode_ == ScreenSpin) view = spin_.at(p, clock_);
    if (mode_ == SpaceCollage) view = collage_.at(p);
#ifdef QCUT_METAL_BOX
    if (mode_ == SawGlitch && opaque) {
      const auto box = camera::Glitch::at(tick / 1e6 * 2000).box();
      if (raster_.render(image_, a, b, out, {&box, 1}, depth::BoxRaster::Material::Saw)) return;
    }
    if (mode_ == Mosaic && opaque) {
      const auto boxes = camera::mosaicBoxes(tick * .002);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Mosaic)) return;
    }
    if (mode_ == Orbit && opaque) {
      const auto pose = motion_.at(p, camera::columnView);
      const auto boxes = camera::columnBoxes(pose, tick / 1e6 * 2000);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Columns)) return;
    }
    if (mode_ == Pivot && opaque) {
      const auto box = camera::pivotBox(tick * .0008);
      if (raster_.render(image_, a, b, out, {&box, 1}, depth::BoxRaster::Material::Pivot)) return;
    }
    if (mode_ == Roll && opaque) {
      const auto box = camera::rollingBox(motion_.at(p, camera::rollView), tick * .002);
      if (raster_.render(image_, a, b, out, {&box, 1}, depth::BoxRaster::Material::Rolling)) return;
    }
    if (mode_ == Blocks && opaque) {
      const auto boxes = camera::blockBoxes(motion_.at(p, camera::blockView), tick * .002);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Blocks)) return;
    }
    if (mode_ == Crane && opaque) {
      const auto planes = camera::foldedPlanes(motion_.at(p, camera::foldedView), tick * .0018);
      if (raster_.render(image_, a, b, out, planes, depth::BoxRaster::Material::Folded)) return;
    }
    if (mode_ == PageGlint && opaque) {
      const auto pose = motion_.at(p, camera::glintView);
      const auto boxes = camera::glintBoxes(pose, tick / 1e6 * 1500);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Glint)) return;
    }
    if (mode_ == PolyCube && opaque) {
      const auto boxes = camera::polyBoxes(tick * .002);
      surface_.resize(depth::Scene::extent * depth::Scene::extent * 4);
      depth::BoxLens lens;
      lens.prism = camera::prismStrength(ms);
      if (raster_.render(image_, a, b, surface_, boxes, depth::BoxRaster::Material::ThinPanels, lens)) {
        post_.resize(surface_.size());
        return camera::finishPrism(image_, surface_, out, post_, ms);
      }
    }
    if (mode_ == Panels && opaque) {
      const double time = tick * .002;
      const auto boxes = camera::panelBoxes(motion_.at(p, camera::panelView), time);
      const auto settings = camera::puzzleLens(true, time);
      const depth::BoxLens lens{settings.redX, -settings.redY, settings.blur, settings.amount,
                                settings.light, unsigned(settings.taps)};
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::TileGrid, lens)) return;
    }
    if (mode_ == Spring && opaque) {
      const auto boxes = camera::springBoxes(tick * .002);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::TileGrid)) return;
    }
    if (mode_ == Tunnel && opaque) {
      const auto boxes = camera::tunnelBoxes(tick * .002, clock_);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::TileGrid)) return;
    }
    if (mode_ == ScreenSpin && opaque) {
      const auto planes = camera::screenSpinPlanes(view, tick * .0025, layout_, clock_);
      if (raster_.render(image_, a, b, out, planes, depth::BoxRaster::Material::Planes)) return;
    }
    if (mode_ == SpaceCollage && opaque) {
      const double time = tick * .002;
      const auto boxes = camera::collageBoxes(view, time, layout_);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Tiles,
                         camera::collageBoxLens(time)))
        return;
    }
    if (mode_ == TileRise && opaque) {
      const auto boxes = camera::tileRiseBoxes(tick * .002, layout_);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Tiles)) return;
    }
    if (mode_ == Collapse && opaque) {
      const auto boxes = camera::collapseBoxes(collapse_.at(p), tick * .0018);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Collapse)) return;
    }
    if (mode_ == Voxel && opaque) {
      const auto boxes = camera::voxelBoxes(voxel_.at(p), tick * .002);
      if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Voxel)) return;
    }
    if (mode_ == GlassFlip && opaque) {
      const auto card = camera::glassCard(glass_.at(p), tick * .002);
      if (raster_.render(image_, a, b, out, {&card, 1}, depth::BoxRaster::Material::Glass,
                         camera::glassLens))
        return;
    }
    if (mode_ == Rebuild && opaque) {
      const double time = camera::rebuildTime(p);
      const auto tiles = camera::rebuildBoxes(rebuild_.at(p), time);
      if (raster_.render(image_, a, b, out, tiles, depth::BoxRaster::Material::Tiles,
                         camera::rebuildLens(time)))
        return;
    }
#endif
    if (mode_ == FlashFall) {
      const auto frame = std::clamp<std::size_t>(std::llround(p * flashFrames_), 1, flashFrames_ - 1);
      const auto draws = grain_.countThrough(frame);
      const auto phase = draws ? layout_.at(draws - 1) : 0.;
      const auto flash = camera::flashExposure(tick * .002, phase, clock_);
#ifdef QCUT_METAL_BOX
      if (opaque) {
        const auto boxes = camera::flashBoxes(tick * .002, flash, clock_);
        if (raster_.render(image_, a, b, out, boxes, depth::BoxRaster::Material::Flash)) return;
      }
#endif
      auto scene = camera::flashFall(a, b, tick * .002, clock_);
      scene.useProjectedOutput();
      return camera::expose(scene, image_, surface_, out, opaque, flash);
    }
    if (mode_ == Flame)
      return camera::blueFlame(image_, a, b, out, surface_, post_, ms);
    if (mode_ == SawGlitch) return camera::Glitch::at(tick / 1e6 * 2000).render(image_, a, b, out, surface_);
    if (mode_ == GlassFlip) return camera::glassFlip(image_, a, b, out, surface_, post_, ms);
    if (mode_ == Ripple)
      return camera::ripple(image_, a, b, out, surface_, post_, ms);
    auto scene = build(a, b, tick, view);
    scene.useProjectedOutput();
    if (mode_ == Blocks || mode_ == Tunnel || mode_ == Spring || mode_ == Slices)
      return scene.draw(image_, out, surface_, opaque);
    // Five columns of ten cubes precede the wipe at the 500 ms delay.
    const float wipe = depth::sine(camera::ranked(ms, 500, 1000, 50));
    const float threshold = (1 - depth::sine(depth::progress(ms, 600, 800))) * 1.914f;
    const float radius = 1.5f * camera::quad(camera::scriptTween(tick * .002, 200, 1600, 1, 3));
    const float time = 10 * camera::scriptTween(tick * .002, 0, 2000, 4, 4);
    const float amplitude = std::sin(time * 20) * 255;
    auto sample = [&](Pixels src, float u, float v) {
      return scene.texture(image_, src, u * image_.width, v * image_.height);
    };
    const float flash = ms <= 310 ? camera::quintic(camera::scriptTween(tick * .002, 200, 100, 2, 0))
                                  : 1 - camera::quintic(camera::scriptTween(tick * .002, 300, 100, 1, 1));
    const float film = camera::quintic(camera::scriptTween(tick * .002, 200, 200, 3, 2));
    const float gain = mode_ == Collapse ? camera::collapseGain(tick * .0018) : 1;
    const float glint = camera::quad(camera::phaseAt(tick / 1e6 * 1500, 1300, 200));
    if (mode_ == PolyCube || mode_ == Panels || mode_ == Rebuild || mode_ == SpaceCollage) {
      scene.drawSquare(surface_, opaque, [&](const depth::Face& f, float u, float v) {
        if (f.gain == 0) return sample(a, u, v);
        if (f.gain == 1) return sample(b, u, v);
        // The square target rounds once, after the two filtered texels are mixed.
        const float x = u * image_.width, y = v * image_.height;
        return mixColor(rgba8::sampleBytesXY(image_, a, x, y),
                        rgba8::sampleBytesXY(image_, b, x, y), f.gain);
      });
      if (mode_ == PolyCube) return camera::prism(image_, surface_, out, post_, ms);
      const auto lens =
          mode_ == SpaceCollage ? camera::collageLens(tick * .002) : camera::puzzleLens(mode_ == Panels, ms);
      return camera::applyLens(image_, surface_, out, post_, lens);
    }
    // The folded panels are open on both sides, even with opaque input.
    scene.draw(image_, out, surface_, mode_ != Crane && opaque,
               [&](const depth::Face& f, float u, float v) {
                 if (mode_ == ScreenSpin) return camera::scatterColor(sample(f.pixels, u, v));
                 if (mode_ == FilmDrop) {
                   auto c = sample(f.pixels, u, v);
                   return f.gain == 0 ? c : camera::develop(c, film, flash);
                 }
                 if (mode_ == PhotoFlip) {
                   const bool reverse = ms >= 1000;
                   const float y = reverse ? 1 - v : v;
                   if (u < .05f || u > .95f || y < .05f || y > .9f)
                     return Color{255, 255, 255, 255};
                   return sample(f.pixels, u, v);
                 }
                 if (mode_ == PageGlint) {
                   auto c = sample(f.pixels, u, v);
                   return f.blend == depth::Composite::Replace ? camera::glint(c, u, glint) : c;
                 }
                 if (mode_ == Orbit) return sample(v <= wipe ? b : a, u, v);
                 if (mode_ == Steps || mode_ == Mosaic) {
                   auto c = sample(f.pixels, u, v);
                   for (auto& k : c) k *= f.gain;
                   return c;
                 }
                 const auto left = sample(a, u, v);
                 const auto right = sample(b, u, v);
                 if (mode_ == Roll)
                   return camera::lightning(left, right, u, v, radius, time, amplitude);
                 float amount = f.gain;
                 if (mode_ == Voxel)
                   amount = smoothStep(threshold - .5f, threshold,
                                       (1 + 2 * (u - f.offset - v + f.row)) * .707f);
                 auto c = mixColor(left, right, amount);
                 if (mode_ == TileRise) return camera::scatterColor(c);
                 if (mode_ == Collapse)
                   for (auto& k : c) k *= gain;
                 return c;
               });
  }
};
}  // namespace qcut::transitions
