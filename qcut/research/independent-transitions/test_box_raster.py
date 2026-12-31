"""Independent regression probes for the square, depth-tested box and card scenes."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "camera-effect.hpp"
#include <cassert>
#include <cstdio>

#if defined(FAKE_GPU)
namespace qcut::transitions::depth {
struct BoxRaster::Frames {};
BoxRaster::BoxRaster() = default;
BoxRaster::~BoxRaster() = default;
static int attempts;
bool BoxRaster::render(const Sampler&, Pixels, Pixels, Output,
                       std::span<const BoxInstance>, Material, BoxLens) {
  ++attempts;
  return false;
}
}
#elif defined(QCUT_METAL_BOX)
#include "ae-metal.hpp"
#endif

using namespace qcut::transitions;
using Bytes = std::vector<std::uint8_t>;

Bytes ramp(std::size_t w, std::size_t h, bool incoming) {
  Bytes data(w * h * 4);
  for (std::size_t y = 0; y < h; ++y) {
    for (std::size_t x = 0; x < w; ++x) {
      const auto i = (y * w + x) * 4;
      data[i] = (x * 255) / w;
      data[i + 1] = (y * 255) / h;
      data[i + 2] = incoming ? 220 : 35;
      data[i + 3] = 255;
    }
  }
  return data;
}

template <class Effect>
void frames(Effect& effect) {
  auto a = ramp(129, 73, false), b = ramp(129, 73, true);
  Bytes out(a.size());
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  effect.render(a, b, out, .5);
  Bytes middle = out;
  effect.render(a, b, out, .25);
  assert(out != middle);
  effect.render(a, b, out, .5);
  assert(out == middle);
  std::fwrite(out.data(), 1, out.size(), stdout);
  a[3] = 0;
  b[3] = 64;
  effect.render(a, b, out, .375);
  std::fwrite(out.data(), 1, out.size(), stdout);
}

#ifdef QCUT_METAL_BOX
template <class Track, class Layout>
void verifyGridTrack(int frames, double duration, Layout layout) {
  Track linear(frames), seek(frames);
  for (int k = 1; k < frames; ++k) {
    const double p = double(k) / frames;
    const double ms = std::round(p * 1e6) * duration;
    const auto boxes = layout(linear.at(p), ms);
    if (k % 5 && k != frames - 1) continue;
    const auto jumped = layout(seek.at(p), ms);
    for (std::size_t i = 0; i < boxes.size(); ++i) {
      assert(boxes[i].clip == jumped[i].clip);
      if (i) assert(boxes[i - 1].clip[3][3] >= boxes[i].clip[3][3]);
    }
  }
}

void solidTransforms() {
  using namespace qcut::transitions::camera;
  using namespace qcut::transitions::depth;
  for (const auto sample : {columnView, foldedView, glintView, rollView, cardView, blockView, panelView}) {
    for (int frames : {48, 50, 61}) {
      OrbitHistory linear(frames), seek(frames);
      for (int i = 1; i < frames; ++i) {
        const double p = double(i) / frames;
        const auto clip = linear.at(p, sample).project({}, {}).clip;
        if (i % 7 && i != frames - 1) continue;
        assert(seek.at(p, sample).project({}, {}).clip == clip);
        seek.at(.001, sample);
        seek.at(p / 2, sample);
        assert(seek.at(p, sample).project({}, {}).clip == clip);
      }
    }
  }
  OrbitCamera pose;
  const auto orientation = pose.aim({0, 3, 8}).axes;
  const auto translated = pose.move({0, 0, 20});
  assert(translated.axes.y.z == orientation.y.z && pose.eye().z == 20);
  assert(blockStartDistance(1125, 20) == 19);
  assert(blockStartDistance(1160, 19) == 20.33f && blockFocus(1160) == 19);
  assert(blockStartDistance(1250, 20) == 19.96f);
  assert(blockStartDistance(1260, 19.99f) == 19.99f);
  assert(blockStartDistance(1260, 0) == 20);
  const auto tiles = mosaicBoxes(1000);
  assert(tiles.size() == 128);
  for (int i = 0; i < 64; ++i) {
    assert(tiles[i].uv == tiles[i + 64].uv);
    assert(tiles[i].amount == 0 && tiles[i + 64].amount == 1);
    assert(tiles[i].clip[3][3] > tiles[i + 64].clip[3][3]);
  }
  const auto saw = Glitch::at(50);
  assert(saw.warp > 0 && saw.time > 0 && saw.mix > 0);
  assert(saw.warp == float(.9 * easedQuad(2.199 / 950)));
  assert(Glitch::at(2000).warp == 0 && Glitch::at(2000).mix == 1);
  const Glitch lattice{0, .82f, 1, 0, 0, 0};
  auto adjacent = lattice;
  adjacent.frequency = std::nextafter(lattice.frequency, 1.f);
  assert(lattice.frequency * 6 == adjacent.frequency * 6);
  assert(lattice.box().uv == adjacent.box().uv);
  const auto columns = columnBoxes({{0, 0, 12}}, 2000);
  assert(columns.size() == 100 && columns.size() * sizeof(BoxInstance) > 4096);
  for (std::size_t i = 0; i < columns.size(); ++i) {
    if (i) assert(columns[i - 1].clip[3][3] >= columns[i].clip[3][3]);
    assert(columns[i].amount == 1);
  }
  std::array<BoxInstance, 100> ties;
  for (int i = 0; i < 100; ++i) {
    ties[i].clip[3][3] = i % 2;
    ties[i].amount = i;
  }
  sortBackToFront(ties);
  for (int i = 0; i < 50; ++i) {
    assert(ties[i].amount == 2 * i + 1);
    assert(ties[i + 50].amount == 2 * i);
  }
  const auto locked = pivotBox(450);
  assert(std::abs(locked.clip[1][1]) < 1e-6f);
  assert(std::isfinite(locked.clip[2][1]));
  assert(openBoxes(0).front().amount == 1);
  assert(tumblePlanes(600).front().clip[3][3] == 45);
}

void transforms() {
  solidTransforms();
  using namespace qcut::transitions::camera;
  for (const auto seed : {0U, 27U, 2026U, 0xffffffffU}) {
    const auto middle = tileRiseBoxes(1000, seed);
    const auto end = tileRiseBoxes(2000, seed);
    std::array<bool, 36> covered{};
    const auto repeated = tileRiseBoxes(1000, seed);
    for (std::size_t i = 0; i < middle.size(); ++i) {
      assert(middle[i].clip == repeated[i].clip);
      assert(middle[i].uv == repeated[i].uv);
      assert(middle[i].amount == repeated[i].amount);
      if (i) assert(middle[i - 1].clip[3][3] >= middle[i].clip[3][3]);
      const int x = std::lround(end[i].uv[0] * 6), y = std::lround(end[i].uv[1] * 6);
      assert(x >= 0 && x < 6 && y >= 0 && y < 6);
      assert(!covered[6 * y + x]);
      covered[6 * y + x] = true;
      assert(end[i].clip[3][3] == 19.5f);
      assert(end[i].amount == 1);
    }
  }
  assert(depth::pagePhase(310, 0, 1400) < depth::pagePhase(310, 1, 1400));
  assert(depth::pagePhase(311, 0, 1400) > depth::pagePhase(311, 1, 1400));
  const auto pages = depth::unfoldBoxes(750);
  assert(pages[0].amount < pages[1].amount);
  assert(std::abs(pages[0].clip[2][0] + .86179596f) < 2e-6f);
  assert(std::abs(pages[1].clip[2][0] - .8617866f) < 2e-6f);

  for (int frames : {48, 60, 120}) {
    verifyGridTrack<CollapseTrack>(frames, .0018, collapseBoxes);
    verifyGridTrack<VoxelTrack>(frames, .002, voxelBoxes);
    RebuildTrack linear(frames), seek(frames);
    GlassTrack spin(frames), jump(frames);
    for (int k = 1; k < frames; ++k) {
      const double p = double(k) / frames;
      const auto view = linear.at(p);
      const auto card = glassCard(spin.at(p), std::round(p * 1e6) * .002);
      if (k % 5 && k != frames - 1) continue;
      assert(card.clip == jump.at(p).project({}, {}).clip);
      assert(card.clip == jump.at(p).project({}, {}).clip);
      const auto boxes = rebuildBoxes(view, rebuildTime(p));
      const auto jumped = rebuildBoxes(seek.at(p), rebuildTime(p));
      const auto repeated = rebuildBoxes(seek.at(p), rebuildTime(p));
      for (std::size_t i = 0; i < boxes.size(); ++i) {
        assert(boxes[i].clip == jumped[i].clip && boxes[i].clip == repeated[i].clip);
        if (i) assert(boxes[i - 1].clip[3][3] >= boxes[i].clip[3][3]);
      }
    }
  }
  CollapseTrack collapse(0);
  const auto peak = collapseBoxes(collapse.at(835. / 1800), 835);
  assert(peak.size() == 27 && peak[0].uv[3] == 1.f / 3);
  assert(peak[0].dispersion == 1.8f);
  VoxelTrack voxel(0);
  const auto half = voxelBoxes(voxel.at(.5), 1000);
  assert(half.size() == 8 && half[0].uv[3] == .5f);
  assert(half[0].amount == .5f && half[0].dispersion == 1);
  GlassTrack spin(48), isolated(0);
  for (double p : {.001, .505, .053, .822, .995}) {
    assert(spin.at(p).project({}, {}).clip == isolated.at(p).project({}, {}).clip);
  }
  const auto first = glassCard(spin.at(.02), 40);
  assert(first.amount == 0 && first.dispersion == 0 && first.grain == 0);
  const auto middle = glassCard(spin.at(.5), 1000);
  assert(middle.amount == .5f && middle.grain == .6f && middle.dispersion == .8f);
  assert(middle.clip[0][0] < -2);
  const auto last = glassCard(spin.at(47. / 48), 1958.334);
  assert(last.amount == 1 && last.dispersion == 0 && last.grain == 0);
  assert(std::abs(last.clip[3][0]) < 1e-9f);
  float fade = 0;
  rebuildTiles(200, [&](int row, int col, depth::Vec, float mix) {
    if (row == 4 && col == 5) fade = mix;
  });
  assert(std::abs(fade - .00051868137f) < 1e-8f);
}
#endif

#if defined(QCUT_METAL_BOX) && !defined(FAKE_GPU)
void verifyGPU() {
  using namespace qcut::transitions::depth;
  BoxRaster raster;
  const Sampler image(129, 73);
  auto a = ramp(129, 73, false), b = ramp(129, 73, true);
  Bytes direct(a.size()), actual(a.size());
  {
    const auto defaults = camera::rebuildLens(1100);
    assert(defaults.taps == 10 && defaults.highlight == 1);
    const auto lens = camera::collageBoxLens(1100);
    assert(lens.taps == 12 && lens.highlight == .35f && lens.radius == 9.5f);
    assert(camera::collageBoxLens(1111).strength == 0);
    // Round the uniform before the shader gain. Fusing both steps moves red by one ULP.
    assert(camera::collageBoxLens(1000).redX == 0x1.709e84p-7f);

    camera::CollageTrack poses(48);
    CameraEffect collage(129, 73, "camera-space-collage", 48);
    for (double p : {.5, .25, .5}) {
      const double ms = std::round(p * 1e6) * .002;
      const auto tiles = camera::collageBoxes(poses.at(p), ms, 27);
      const auto settings = camera::collageBoxLens(ms);
      assert(raster.render(image, a, b, direct, tiles, BoxRaster::Material::Tiles, settings));
      collage.render(a, b, actual, p);
      assert(actual == direct);
      if (p != .5) continue;
      auto other = settings;
      other.taps = defaults.taps;
      assert(raster.render(image, a, b, direct, tiles, BoxRaster::Material::Tiles, other));
      assert(actual != direct);
      other = settings;
      other.highlight = defaults.highlight;
      assert(raster.render(image, a, b, direct, tiles, BoxRaster::Material::Tiles, other));
      assert(actual != direct);
    }
  }

  for (const auto& clock : {camera::TweenClock{}, camera::TweenClock::parse("0:4,2:6", 3)}) {
    camera::ScreenSpinTrack poses(48);
    CameraEffect spin(129, 73, "camera-screen-spin", 48, 0, clock);
    for (double p : {.5, .125, .75, .5}) {
      const double ms = std::round(p * 1e6) * .0025;
      const auto panels = camera::screenSpinPlanes(poses.at(p, clock), ms, 0, clock);
      assert(raster.render(image, a, b, direct, panels, BoxRaster::Material::Planes));
      spin.render(a, b, actual, p);
      assert(actual == direct);
    }
  }
  {
    camera::ScatterStream stream(27);
    CameraEffect fall(129, 73, "camera-flash-fall", 48, 27);
    for (int frame : {18, 6, 18}) {
      const double p = frame / 48.;
      const auto exposure = camera::flashExposure(std::round(p * 1e6) * .002,
                                                   stream.at(2 * frame - 1));
      const auto boxes = camera::flashBoxes(std::round(p * 1e6) * .002, exposure);
      assert(!raster.render(image, a, b, direct, {boxes.data(), 1}, BoxRaster::Material::Flash));
      assert(raster.render(image, a, b, direct, boxes, BoxRaster::Material::Flash));
      fall.render(a, b, actual, p);
      assert(actual == direct);
    }
  }
  assert(!raster.render(image, a, b, direct, {}, BoxRaster::Material::Tiles));
  std::array<BoxInstance, 43> tooMany;
  assert(!raster.render(image, a, b, direct, tooMany, BoxRaster::Material::Tiles));
  {
    using Mode = BoxRaster::Material;
    const auto columns = camera::columnBoxes({{0, 0, 12}}, 0);
    assert(raster.render(image, a, b, direct, columns, Mode::Columns));
    const auto tiles = camera::mosaicBoxes(1000);
    assert(raster.render(image, a, b, actual, tiles, Mode::Mosaic));
    assert(actual[3] == 255);
    const auto saw = camera::Glitch::at(1000).box();
    assert(raster.render(image, a, b, actual, {&saw, 1}, Mode::Saw));
    bool blended = false;
    for (std::size_t i = 3; i < actual.size(); i += 4) blended |= actual[i] < 255;
    assert(blended);
    const auto planes = tumblePlanes(525);
    assert(raster.render(image, a, b, actual, planes, Mode::Tumble));
    const auto resolved = actual;
    assert(resolved != direct);
    assert(raster.render(image, a, b, actual, columns, Mode::Columns));
    assert(actual == direct);
    assert(raster.render(image, a, b, actual, planes, Mode::Tumble));
    assert(actual == resolved);
  }
  CameraEffect tunnel(129, 73, "camera-tunnel", 48);
  const auto tunnelGrid = camera::tunnelBoxes(875);
  assert(tunnelGrid.size() == 200);
  assert(raster.render(image, a, b, direct, tunnelGrid, BoxRaster::Material::TileGrid));
  tunnel.render(a, b, actual, 21. / 48);
  assert(actual == direct);
  for (const auto& tile : tunnelGrid) assert(tile.rotateFloorTriangle == 1);
  for (const auto& tile : camera::panelBoxes(875)) assert(tile.rotateFloorTriangle == 0);
  const auto clock = camera::TunnelClock::parse("20:1,160:2");
  CameraEffect replay(129, 73, "camera-tunnel", 48, 27, clock);
  const auto delayed = camera::tunnelBoxes(875, clock);
  assert(raster.render(image, a, b, direct, delayed, BoxRaster::Material::TileGrid));
  assert(direct != actual);
  replay.render(a, b, actual, 21. / 48);
  assert(direct == actual);

  CameraEffect mosaic(129, 73, "camera-rebuild", 48);
  CameraEffect rising(129, 73, "camera-tile-rise", 48, 2026);
  DepthEffect pages(129, 73, "book-unfold");
  CameraEffect glass(129, 73, "camera-glass-flip", 48);
  CameraEffect collapse(129, 73, "camera-collapse", 48), voxel(129, 73, "camera-voxel", 48);
  camera::CollapseTrack fall(48);
  camera::VoxelTrack orbit(48);
  camera::GlassTrack spin(48);
  camera::RebuildTrack track(48);
  assert(!raster.render(image, a, b, direct, unfoldBoxes(1000), BoxRaster::Material::Glass));
  for (double p : {35. / 48, 5. / 48, .5}) {
    const double ms = camera::rebuildTime(p);
    const auto boxes = camera::rebuildBoxes(track.at(p), ms);
    assert(raster.render(image, a, b, direct, boxes, BoxRaster::Material::Tiles,
                         camera::rebuildLens(ms)));
    mosaic.render(a, b, actual, p);
    assert(actual == direct);
    assert(raster.render(image, a, b, direct, unfoldBoxes(ms), BoxRaster::Material::Pages));
    pages.render(a, b, actual, p);
    assert(actual == direct);
    const auto card = camera::glassCard(spin.at(p), std::round(p * 1e6) * .002);
    assert(raster.render(image, a, b, direct, {&card, 1}, BoxRaster::Material::Glass,
                         camera::glassLens));
    glass.render(a, b, actual, p);
    assert(actual == direct);
    if (p < .25) assert(actual[3] == 0);
    if (p == .5) assert(actual[3] == 255);

    const auto tick = std::round(p * 1e6);
    const auto tiles = camera::tileRiseBoxes(tick * .002, 2026);
    assert(raster.render(image, a, b, direct, tiles, BoxRaster::Material::Tiles));
    rising.render(a, b, actual, p);
    assert(actual == direct);
    const auto pile = camera::collapseBoxes(fall.at(p), tick * .0018);
    assert(raster.render(image, a, b, direct, pile, BoxRaster::Material::Collapse));
    collapse.render(a, b, actual, p);
    assert(actual == direct);
    if (p == .5) assert(actual[3] == 0);
    const auto cubes = camera::voxelBoxes(orbit.at(p), tick * .002);
    assert(raster.render(image, a, b, direct, cubes, BoxRaster::Material::Voxel));
    voxel.render(a, b, actual, p);
    assert(actual == direct && actual[3] == 255);
  }
}
#endif

int main() {
  const auto early = camera::flashExposure(250, .5f);
  const auto late = camera::flashExposure(500, .75f);
  assert(std::abs(early.gain - 1.06249375f) < 1e-6f);
  assert(std::abs(early.grain - .199988f) < 1e-6f);
  assert(late.gain == 1 && late.grain == .8f && late.scratches == .6f);
  assert(early.time == .5f && late.time == .75f);
  assert(std::abs(camera::scriptTween(0, 200, 100, 2, 0) - .02079) < 1e-9);
  assert(std::abs(camera::scriptTween(500, 200, 1000, 0, 199) - .2998) < 1e-9);
  assert(camera::scriptTween(1200, 200, 1000, 0, 199) == 1);
#if defined(QCUT_METAL_BOX)
  transforms();
#if !defined(FAKE_GPU)
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  verifyGPU();
#endif
#endif
  CameraEffect mosaic(129, 73, "camera-rebuild", 48);
  DepthEffect unfold(129, 73, "book-unfold");
  frames(mosaic);
  CameraEffect rising(129, 73, "camera-tile-rise", 48, 2026);
  frames(rising);
  CameraEffect spin(129, 73, "camera-screen-spin", 48, 0);
  CameraEffect collage(129, 73, "camera-space-collage", 48, 2026);
  frames(spin);
  frames(collage);
  frames(unfold);
  CameraEffect glass(129, 73, "camera-glass-flip", 48);
  frames(glass);
  CameraEffect collapse(129, 73, "camera-collapse", 48), voxel(129, 73, "camera-voxel", 48);
  frames(collapse);
  frames(voxel);
  for (const auto id : {"box-open", "card-push", "square-tumble"}) {
    DepthEffect hinged(129, 73, id, 48);
    frames(hinged);
  }
  for (const auto id : {"camera-spring", "camera-panel-slice", "camera-tunnel", "camera-flash-fall",
                        "camera-pivot", "camera-orbit", "camera-crane", "camera-page-glint",
                        "camera-blocks", "camera-roll", "dissolving-cubes", "camera-saw-glitch"}) {
    CameraEffect grid(129, 73, id, 48);
    frames(grid);
  }
#if defined(FAKE_GPU)
  // Endpoints and frames with translucent input never reach the opaque pipeline.
  assert(depth::attempts == 3 * 23);
#endif
}
"""


class BoxRasterTests(unittest.TestCase):
    def probe(self, *, metal=False, failed=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "boxes"
            flags = ["-std=c++20", "-O3", "-Wall", "-Wextra", "-Werror", "-I", ROOT]
            if metal or failed:
                flags.append("-DQCUT_METAL_BOX")
            if failed:
                flags.append("-DFAKE_GPU")
            if metal:
                flags.extend(["-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                              ROOT / "box-raster.mm"])
            flags.extend(["-x", "objective-c++" if metal else "c++", "-", "-o", binary])
            subprocess.run([*compiler, *flags], input=PROBE, text=True, check=True, timeout=90)
            run = subprocess.run([binary], stdout=subprocess.PIPE, timeout=45)
            if metal and run.returncode == 77:
                self.skipTest("Shared Metal textures unavailable")
            run.check_returncode()
            self.assertEqual(len(run.stdout), 2 * 23 * 129 * 73 * 4)
            return run.stdout

    def test_clocks_seek_and_failed_gpu(self):
        self.assertEqual(self.probe(failed=True), self.probe())

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_metal_raster_and_translucent_fallback(self):
        result = self.probe(metal=True)
        cpu = self.probe()
        size = 129 * 73 * 4
        for start in range(size, len(result), 2 * size):
            self.assertEqual(result[start:start + size], cpu[start:start + size])


if __name__ == "__main__":
    unittest.main()
