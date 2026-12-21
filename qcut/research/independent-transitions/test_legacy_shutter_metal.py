"""Compare the Metal shutter kernels with the portable path using generated gradients."""

import sys
import unittest

from optical_probe import run_optical_probe


PROBE = r"""
  for (auto [width, height] : {std::pair{127, 75}, std::pair{79, 125}}) {
    Sampler image(width, height);
    Frame pixels(width * height * 4), cpu(pixels.size()), gpu(pixels.size());
    for (int y = 0; y < height; ++y) {
      for (int x = 0; x < width; ++x) {
        int i = 4 * (y * width + x);
        pixels[i] = x * 255 / width;
        pixels[i+1] = y * 255 / height;
        pixels[i+2] = (y * 9 + x * 11) % 256;
        pixels[i+3] = 255;
      }
    }
    auto compare = [&] {
      for (size_t i = 0; i < cpu.size(); ++i) assert(std::abs(cpu[i] - gpu[i]) <= 1);
    };
    for (int n : {36, 53}) {
      std::vector<legacy::Pose> path;
      for (int j = 0; j < n; ++j)
        path.push_back(legacy::pose(image, .8f, .3f, .91f + j * .001f, j * .5f));
      legacy::expose(image, pixels, cpu, path, .41f, .72f, n == 36);
      assert(legacy::metalExpose(image, pixels, gpu, path, .41f, .72f, n == 36));
      compare();
    }
    legacy::straightZoom(image, pixels, cpu, .5f, .5f, 58, 24);
    assert(legacy::metalStraightZoom(image, pixels, gpu, .5f, .5f, 58, 24));
    compare();
    legacy::blur(image, pixels, cpu, 34, 1.4f, 145);
    assert(legacy::metalBlur(image, pixels, gpu, 34, 1.4f, 145));
    compare();
    std::array<legacy::Pose, 54> tooLong{};
    assert(!legacy::metalExpose(image, pixels, gpu, tooLong, .5f, .5f, true));
  }
"""


@unittest.skipUnless(sys.platform == "darwin", "Requires Metal")
class LegacyShutterMetalTests(unittest.TestCase):
    def test_mirrored_and_clamped_trajectories_zoom_and_blur(self):
        run_optical_probe(stem="bokeh", header="legacy-shutter", body=PROBE)
