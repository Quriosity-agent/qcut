"""Check projected effects against synthetic calibration renders from the native bridge."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#import <Metal/Metal.h>
#include "projected-effect.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(std::string_view id, Color early, Color middle, Color late) {
  constexpr unsigned width = 160, height = 90;
  Frame a(4 * width * height), b(a.size()), out(a.size());
  for (unsigned y = 0; y < height; ++y) {
    for (unsigned x = 0; x < width; ++x) {
      const auto i = (y * width + x) * 4;
      a[i] = x + 3 * y;
      a[i + 1] = 7 * x + y;
      a[i + 2] = 13 * y + 15;
      a[i + 3] = 96 + (x + y) % 160;
      b[i] = 5 * y + x;
      b[i + 1] = 5 * x + 17;
      b[i + 2] = x + 3 * y;
      b[i + 3] = 64 + (x + 3 * y) % 192;
    }
  }
  assert(ProjectedEffect::supports(id));
  ProjectedEffect effect(width, height, id);
  auto verify = [&](double p, Color expected) {
    effect.render(a, b, out, p);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t i = k; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum / double(width * height) - expected[k]) < .12);
    }
  };
  verify(.5, middle);
  const auto first = out;
  // Flipping the plane diagonal shifts the noise phase without a clear change in frame means.
  const auto checkSeed = [&](unsigned frame, unsigned x, unsigned y, Color expected) {
    effect.render(a, b, out, frame / 40.);
    const auto actual = readColor(out, 4 * (y * width + x));
    for (unsigned c = 0; c < 4; ++c) assert(std::abs(actual[c] - expected[c]) <= 2);
  };
  if (id == "stripe-pull") checkSeed(20, 145, 34, {99, 139, 121, 255});
  if (id == "center-wash") checkSeed(17, 106, 57, {185, 54, 69, 240});
  if (id == "crystal-fog") checkSeed(8, 108, 56, {153, 82, 159, 235});
  if (id == "prism-scatter") checkSeed(26, 133, 63, {252, 104, 104, 253});
  verify(.65, late);
  verify(.35, early);
  const auto beforeFlash = out;
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  effect.render(b, a, out, .35);
  assert(out != beforeFlash);
  effect.render(a, b, out, .5);
  assert(out == first);
}

void checkSpiralBoundary() {
  auto render = [](unsigned width, unsigned height, double progress, unsigned x, unsigned y,
                   Color expected) {
    Frame a(4 * width * height), b(a.size()), out(a.size());
    for (unsigned i = 0; i < a.size(); i += 4) {
      a[i] = 180;
      b[i + 2] = 200;
      a[i + 1] = b[i + 1] = 20;
      a[i + 3] = b[i + 3] = 255;
    }
    ProjectedEffect(width, height, "spiral-push").render(a, b, out, progress);
    const auto pixel = readColor(out, 4 * (y * width + x));
    for (unsigned c = 0; c < 4; ++c) assert(std::abs(pixel[c] - expected[c]) <= 1);
  };
  render(320, 180, .775, 5, 62, {175, 20, 6, 255});
  render(356, 200, .52, 127, 35, {11, 20, 187, 255});
}

int main() {
  assert(!ProjectedEffect::supports("unsupported"));
  try {
    ProjectedEffect invalid(3, 2, "unsupported");
    assert(false);
  } catch (const std::invalid_argument&) {}
  @autoreleasepool {
    if (!MTLCreateSystemDefaultDevice()) return 77;
  }
  checkSpiralBoundary();
  // Mean RGBA at frames 14, 20 and 26 of a 41-frame window with partially transparent inputs.
  check("pulse-sparks", {167.361f, 157.851f, 160.523f, 244.082f},
        {173.957f, 150.813f, 164.673f, 244.667f}, {187.371f, 160.488f, 158.008f, 244.197f});
  check("neon-shards", {165.756f, 157.321f, 154.288f, 243.742f},
        {230.857f, 223.254f, 241.573f, 243.624f}, {189.694f, 168.009f, 162.837f, 243.506f});
  check("stripe-scatter", {172.121f, 160.074f, 158.306f, 243.690f},
        {181.632f, 160.872f, 154.944f, 243.670f}, {189.280f, 165.487f, 155.877f, 243.683f});
  check("prism-scatter", {166.678f, 162.179f, 157.058f, 243.508f},
        {168.546f, 163.361f, 156.526f, 244.186f}, {173.035f, 167.070f, 154.771f, 243.968f});
  check("ice-burst", {178.457f, 187.175f, 198.567f, 249.556f},
        {191.305f, 213.650f, 231.656f, 249.629f}, {185.298f, 199.724f, 217.822f, 249.532f});
  check("heart-spray", {170.391f, 165.689f, 166.810f, 249.428f},
        {188.000f, 166.996f, 155.567f, 249.680f}, {189.843f, 166.609f, 155.788f, 249.513f});
  check("spring-fade", {172.561f, 163.105f, 157.614f, 243.455f},
        {179.118f, 164.226f, 157.203f, 243.603f}, {185.156f, 165.479f, 156.620f, 243.702f});
  check("mist-reveal", {171.514f, 164.963f, 161.503f, 243.640f},
        {175.442f, 165.698f, 158.785f, 243.454f}, {187.239f, 166.390f, 156.682f, 243.612f});
  check("charred-split", {189.829f, 164.590f, 152.256f, 246.753f},
        {189.845f, 166.604f, 155.790f, 243.595f}, {189.854f, 166.603f, 155.789f, 243.595f});
  check("glitch-bands", {183.715f, 174.688f, 169.697f, 243.811f},
        {190.309f, 176.031f, 169.779f, 243.282f}, {193.317f, 176.324f, 168.343f, 243.644f});
  check("glitch-tiles", {158.068f, 160.563f, 159.327f, 245.647f},
        {168.682f, 160.382f, 154.949f, 243.939f}, {181.683f, 162.963f, 153.915f, 247.595f});
  check("stripe-offset", {170.221f, 162.171f, 157.675f, 243.657f},
        {178.813f, 164.179f, 156.301f, 243.612f}, {187.961f, 166.173f, 155.567f, 243.598f});
  check("ripple-left", {170.200f, 161.547f, 155.536f, 243.788f},
        {175.760f, 165.303f, 158.123f, 244.513f}, {187.247f, 168.544f, 157.469f, 244.099f});
  check("neon-pulse", {171.540f, 172.955f, 171.596f, 255.000f},
        {193.918f, 170.956f, 159.728f, 255.000f}, {193.919f, 170.955f, 159.729f, 255.000f});
  check("soft-wipe", {188.861f, 174.708f, 163.688f, 245.496f},
        {199.230f, 177.370f, 159.365f, 245.496f}, {197.857f, 178.356f, 164.285f, 245.496f});
  check("rose-rings", {168.495f, 162.665f, 159.289f, 249.520f},
        {213.302f, 196.121f, 199.092f, 253.127f}, {190.353f, 167.477f, 156.136f, 249.637f});
  check("spiral-push", {172.861f, 161.275f, 159.247f, 249.481f},
        {178.686f, 163.715f, 153.619f, 249.599f}, {185.433f, 167.777f, 157.942f, 249.494f});
  check("echo-fade", {171.362f, 162.449f, 158.080f, 243.650f},
        {179.118f, 164.226f, 157.203f, 243.603f},
        {186.903f, 165.958f, 156.192f, 243.612f});
  check("dolly-fade", {176.744f, 162.830f, 160.122f, 249.771f},
        {183.243f, 156.633f, 157.671f, 249.729f},
        {187.297f, 157.720f, 152.974f, 249.591f});
  check("squeeze-focus", {169.816f, 163.012f, 159.194f, 243.997f},
        {203.152f, 178.239f, 166.656f, 247.015f},
        {191.753f, 169.626f, 156.753f, 244.105f});
  check("wave-gate", {191.850f, 166.437f, 153.863f, 255.000f},
        {191.961f, 169.323f, 151.858f, 255.000f},
        {188.815f, 169.002f, 153.986f, 255.000f});
  check("white-rim", {172.589f, 171.797f, 167.365f, 255.000f},
        {184.242f, 180.809f, 182.265f, 255.000f},
        {207.744f, 193.318f, 177.582f, 255.000f});
  check("invert-trace", {108.422f, 111.892f, 113.458f, 249.479f},
        {69.618f, 84.241f, 91.504f, 249.541f},
        {104.473f, 110.980f, 113.891f, 249.553f});
  check("spectrum-wipe", {177.808f, 163.165f, 164.739f, 243.274f},
        {191.404f, 172.666f, 166.272f, 242.774f},
        {198.322f, 170.499f, 165.688f, 243.671f});
  check("light-burst", {218.407f, 202.279f, 180.932f, 243.650f},
        {249.134f, 249.024f, 225.847f, 243.603f},
        {234.924f, 210.859f, 178.517f, 243.612f});
  check("cross-light", {189.288f, 176.162f, 168.550f, 255.000f},
        {205.589f, 182.188f, 172.423f, 255.000f},
        {203.194f, 177.128f, 168.039f, 255.000f});
  check("red-sweep", {190.441f, 168.530f, 162.839f, 243.280f},
        {193.444f, 168.303f, 153.215f, 243.760f},
        {189.843f, 166.609f, 155.788f, 243.595f});
  check("dream-light", {180.738f, 170.201f, 169.699f, 253.647f},
        {204.429f, 197.290f, 195.171f, 255.000f},
        {212.698f, 184.120f, 186.432f, 254.793f});
  check("cutout-flash", {177.495f, 172.580f, 167.013f, 243.816f},
        {184.188f, 176.922f, 172.483f, 244.028f},
        {170.316f, 148.269f, 154.107f, 244.019f});
  check("blue-sweep", {172.441f, 169.543f, 167.201f, 255.000f},
        {175.772f, 182.134f, 181.694f, 255.000f},
        {182.778f, 195.553f, 193.879f, 255.000f});
  check("rainbow-sweep", {211.199f, 234.351f, 205.728f, 249.556f},
        {239.030f, 247.501f, 238.096f, 249.629f},
        {198.952f, 186.946f, 167.575f, 249.532f});
  check("light-bleed", {181.658f, 170.637f, 159.639f, 243.650f},
        {208.699f, 192.562f, 163.588f, 243.603f},
        {196.183f, 173.529f, 156.486f, 243.612f});
  check("focus-wipe", {174.734f, 163.709f, 163.628f, 255.000f},
        {185.180f, 168.535f, 163.869f, 255.000f},
        {195.650f, 170.857f, 164.454f, 255.000f});
  check("lens-rush", {167.911f, 163.670f, 159.540f, 243.649f},
        {166.938f, 164.415f, 159.977f, 243.416f},
        {191.509f, 168.394f, 154.291f, 243.821f});
  check("elastic-zoom", {171.958f, 166.332f, 162.382f, 255.000f},
        {175.068f, 165.062f, 158.808f, 255.000f},
        {187.784f, 167.158f, 158.187f, 255.000f});
  check("block-focus", {169.291f, 169.183f, 167.585f, 255.000f},
        {172.874f, 168.653f, 171.056f, 255.000f},
        {181.236f, 172.692f, 166.645f, 255.000f});
  check("lateral-focus", {180.522f, 172.371f, 163.696f, 255.000f},
        {188.142f, 168.419f, 163.991f, 255.000f},
        {192.588f, 174.329f, 162.267f, 255.000f});
  check("slat-focus", {186.222f, 172.738f, 170.697f, 255.000f},
        {197.324f, 173.254f, 161.830f, 255.000f},
        {193.852f, 170.292f, 158.979f, 255.000f});
  check("drop-wave", {175.157f, 163.930f, 158.606f, 249.341f},
        {186.122f, 166.976f, 158.550f, 249.552f},
        {190.497f, 166.818f, 154.950f, 249.517f});
  check("stripe-pull", {179.976f, 172.081f, 168.058f, 255.000f},
        {182.754f, 170.478f, 165.820f, 255.000f},
        {184.939f, 169.793f, 162.672f, 255.000f});
  check("glass-focus", {177.206f, 165.040f, 161.862f, 255.000f},
        {183.141f, 165.527f, 161.041f, 255.000f},
        {188.867f, 167.677f, 160.199f, 255.000f});
  check("echo-pan", {168.626f, 161.131f, 158.620f, 243.636f},
        {179.345f, 155.141f, 158.592f, 243.603f},
        {189.850f, 165.125f, 155.923f, 243.595f});
  check("stretch-focus", {171.425f, 165.245f, 157.433f, 249.794f},
        {178.067f, 163.642f, 155.561f, 250.096f},
        {188.455f, 171.953f, 157.497f, 249.767f});
  check("liquid-focus", {173.072f, 169.979f, 165.271f, 255.000f},
        {182.845f, 172.846f, 161.280f, 255.000f},
        {191.192f, 174.017f, 160.217f, 255.000f});
  check("swell-focus", {173.430f, 164.590f, 159.307f, 249.795f},
        {190.198f, 168.936f, 164.400f, 250.826f},
        {189.467f, 169.926f, 157.566f, 249.822f});
  check("center-wash", {166.756f, 163.872f, 160.911f, 249.474f},
        {187.898f, 166.878f, 155.138f, 249.716f},
        {189.842f, 166.608f, 155.788f, 249.513f});
  check("echo-shift", {171.423f, 162.600f, 158.226f, 243.510f},
        {178.050f, 161.408f, 157.216f, 243.138f},
        {186.764f, 166.114f, 156.327f, 243.458f});
  check("white-switch", {174.196f, 163.238f, 157.934f, 249.547f},
        {249.429f, 249.429f, 249.429f, 249.817f},
        {184.408f, 165.585f, 156.697f, 249.546f});
  check("white-switch-ii", {177.403f, 166.868f, 161.945f, 249.550f},
        {248.825f, 248.865f, 248.799f, 249.147f},
        {188.884f, 169.467f, 160.513f, 249.527f});
  check("full-rotation", {211.978f, 176.096f, 188.165f, 255.000f},
        {205.227f, 186.571f, 203.810f, 255.000f},
        {196.834f, 185.795f, 212.685f, 255.000f});
  check("blue-scan", {5.908f, 15.079f, 40.746f, 255.000f},
        {7.805f, 19.467f, 46.499f, 255.000f},
        {11.110f, 22.408f, 49.570f, 254.975f});
  check("leak-dissolve", {176.990f, 169.699f, 165.879f, 243.650f},
        {232.863f, 229.209f, 218.294f, 243.603f},
        {197.347f, 173.257f, 160.125f, 243.612f});
  check("stretch-zoom", {176.449f, 165.622f, 161.860f, 250.126f},
        {181.497f, 146.807f, 151.283f, 249.304f},
        {181.801f, 155.520f, 153.119f, 248.646f});
  check("sphere-focus", {167.293f, 166.254f, 155.373f, 249.783f},
        {174.599f, 164.376f, 154.769f, 250.035f},
        {183.496f, 173.194f, 153.494f, 249.905f});
  check("neon-converge", {243.348f, 240.600f, 246.881f, 255.000f},
        {245.190f, 246.237f, 251.410f, 255.000f},
        {242.655f, 236.703f, 244.843f, 255.000f});
  check("echo-flash", {171.809f, 163.519f, 159.624f, 244.352f},
        {178.902f, 162.574f, 158.378f, 244.223f},
        {180.444f, 164.598f, 157.228f, 243.745f});
  check("gold-sand", {207.419f, 196.665f, 186.394f, 248.855f},
        {223.523f, 210.867f, 203.518f, 248.477f},
        {238.412f, 215.928f, 207.773f, 248.908f});
  check("scan-grit", {146.927f, 139.751f, 136.658f, 238.306f},
        {141.607f, 132.114f, 127.508f, 225.620f},
        {155.000f, 146.806f, 143.667f, 249.507f});
  check("light-streaks", {208.414f, 199.458f, 196.578f, 249.446f},
        {224.198f, 212.100f, 211.103f, 249.163f},
        {221.559f, 202.174f, 196.642f, 249.444f});
  check("twin-drops", {168.128f, 156.602f, 150.855f, 249.350f},
        {189.843f, 166.609f, 155.788f, 249.513f},
        {189.843f, 166.609f, 155.788f, 249.513f});
  check("curtain-wind", {172.549f, 161.704f, 157.790f, 249.484f},
        {179.458f, 160.847f, 156.810f, 249.535f},
        {186.374f, 164.046f, 156.206f, 249.471f});
  check("grid-drift", {170.554f, 164.014f, 160.224f, 243.758f},
        {176.550f, 166.377f, 159.901f, 243.846f},
        {182.359f, 166.781f, 158.451f, 244.039f});
  check("alternating-bands", {188.433f, 167.608f, 158.589f, 245.496f},
        {173.681f, 162.346f, 163.231f, 245.510f},
        {170.458f, 162.574f, 159.868f, 245.539f});
  check("prism-layers", {165.982f, 157.350f, 156.730f, 249.610f},
        {180.794f, 134.152f, 158.945f, 247.749f},
        {192.478f, 160.766f, 156.306f, 248.089f});
  check("tape-jump", {176.691f, 167.036f, 163.695f, 255.000f},
        {182.049f, 168.642f, 161.244f, 255.000f},
        {188.565f, 169.658f, 161.080f, 254.897f});
  check("movie-scratches", {155.766f, 150.911f, 148.860f, 243.662f},
        {178.823f, 178.823f, 178.823f, 243.575f},
        {179.862f, 170.169f, 166.005f, 243.580f});
  check("step-slide", {172.225f, 162.404f, 158.649f, 243.218f},
        {184.245f, 165.443f, 155.456f, 243.029f},
        {189.818f, 169.019f, 156.471f, 243.715f});
  check("fault-bars", {169.358f, 187.702f, 158.160f, 243.636f},
        {148.209f, 147.489f, 147.957f, 243.595f},
        {186.587f, 185.528f, 155.876f, 243.595f});
  check("quake-shards", {145.154f, 138.908f, 135.303f, 200.920f},
        {158.387f, 156.544f, 148.846f, 210.821f},
        {148.674f, 133.059f, 129.979f, 169.538f});
  check("raster-split", {179.080f, 142.977f, 164.844f, 241.837f},
        {175.626f, 146.019f, 160.004f, 242.535f},
        {187.314f, 160.174f, 144.119f, 240.889f});
  check("tile-flash", {171.009f, 167.782f, 161.278f, 255.000f},
        {179.770f, 172.589f, 161.393f, 255.000f},
        {189.906f, 173.109f, 152.265f, 255.000f});
  check("frost-prisms", {177.467f, 168.133f, 167.586f, 249.518f},
        {177.929f, 165.215f, 164.746f, 249.533f},
        {196.736f, 171.705f, 162.885f, 249.513f});
  check("ink-ripple", {209.773f, 203.791f, 198.207f, 243.476f},
        {183.624f, 175.509f, 172.762f, 243.343f},
        {185.583f, 170.336f, 164.150f, 243.751f});
  check("mesh-ripple", {173.319f, 163.103f, 157.880f, 243.670f},
        {179.045f, 163.621f, 157.151f, 243.603f},
        {184.672f, 166.342f, 156.144f, 243.623f});
  check("ink-wheel", {173.374f, 169.266f, 167.224f, 243.650f},
        {186.155f, 168.008f, 159.037f, 243.991f},
        {189.843f, 166.609f, 155.788f, 243.595f});
  check("neon-grating", {186.283f, 174.492f, 177.700f, 243.650f},
        {189.114f, 171.608f, 171.802f, 243.603f},
        {192.590f, 170.238f, 164.717f, 243.612f});
  check("glitch-pixels", {178.683f, 168.347f, 163.276f, 243.670f},
        {190.026f, 175.774f, 168.608f, 243.603f},
        {188.238f, 169.040f, 159.865f, 243.623f});
  check("row-laser", {169.597f, 162.688f, 160.187f, 249.519f},
        {217.307f, 186.415f, 207.038f, 249.747f},
        {189.739f, 168.133f, 157.540f, 249.514f});
  check("laser-prism", {168.442f, 161.780f, 158.383f, 249.518f},
        {185.254f, 169.511f, 166.052f, 249.505f},
        {189.842f, 166.608f, 155.788f, 249.513f});
  check("heart-sheet", {202.751f, 120.841f, 153.561f, 249.910f},
        {222.778f, 100.285f, 155.613f, 255.000f},
        {208.678f, 121.756f, 158.226f, 249.490f});
  check("crystal-fog", {192.761f, 171.580f, 160.252f, 249.113f},
        {193.919f, 170.955f, 159.729f, 249.080f},
        {193.919f, 170.955f, 159.729f, 249.080f});
  check("memory-blur", {168.835f, 161.887f, 158.407f, 249.524f},
        {179.158f, 164.251f, 157.261f, 249.521f},
        {189.555f, 166.527f, 155.867f, 249.516f});
  check("flash-smear", {243.973f, 243.096f, 242.677f, 255.000f},
        {255.000f, 255.000f, 255.000f, 255.000f},
        {246.855f, 243.778f, 242.295f, 255.000f});
  check("dim-dissolve", {77.145f, 72.952f, 70.870f, 99.345f},
        {53.100f, 48.410f, 46.169f, 60.899f},
        {84.341f, 74.522f, 69.967f, 99.325f});
  check("bounce-blur", {193.257f, 173.162f, 170.726f, 250.769f},
        {197.598f, 170.708f, 170.405f, 251.200f},
        {198.525f, 176.142f, 170.507f, 250.857f});
  check("swipe-smear", {147.187f, 141.750f, 138.884f, 249.119f},
        {141.729f, 132.859f, 133.980f, 248.950f},
        {174.786f, 154.061f, 143.973f, 249.081f});
  check("rainbow-prism", {217.810f, 210.184f, 209.823f, 243.641f},
        {232.633f, 216.584f, 214.479f, 243.613f},
        {216.445f, 197.595f, 195.964f, 243.603f});
  check("zoom-weave", {199.903f, 150.254f, 152.467f, 252.186f},
        {197.894f, 159.982f, 162.289f, 251.837f},
        {196.715f, 174.360f, 163.450f, 250.623f});
  check("drag-trails", {147.101f, 131.736f, 139.198f, 255.000f},
        {105.263f, 75.220f, 97.922f, 255.000f},
        {148.972f, 123.185f, 124.999f, 255.000f});
  check("vertical-lens", {168.231f, 161.017f, 158.401f, 249.540f},
        {171.831f, 151.692f, 154.695f, 249.478f},
        {189.289f, 166.243f, 155.573f, 249.520f});
  check("perlin-haze", {168.346f, 163.877f, 163.056f, 255.000f},
        {164.194f, 166.317f, 166.089f, 255.000f},
        {175.147f, 168.882f, 165.272f, 255.000f});
  check("ripple-flow", {171.572f, 163.162f, 158.353f, 249.559f},
        {180.387f, 164.378f, 158.724f, 249.658f},
        {187.867f, 166.528f, 156.757f, 249.530f});
  check("tv-rewind", {117.345f, 114.267f, 112.798f, 243.612f},
        {249.061f, 249.061f, 249.061f, 243.581f},
        {187.741f, 164.964f, 155.076f, 243.594f});
  check("flash-zoom", {181.116f, 173.281f, 169.623f, 249.569f},
        {245.555f, 245.501f, 248.065f, 251.141f},
        {201.876f, 176.258f, 165.894f, 249.579f});
  check("relief-erosion", {167.606f, 163.859f, 161.939f, 249.518f},
        {171.386f, 158.550f, 160.945f, 249.595f},
        {189.453f, 166.687f, 155.914f, 249.521f});
  check("warm-bloom", {232.935f, 222.873f, 211.397f, 255.000f},
        {249.202f, 243.000f, 232.502f, 255.000f},
        {216.557f, 197.270f, 184.201f, 255.000f});
  check("stagger-pan", {204.030f, 192.884f, 187.372f, 249.457f},
        {164.966f, 151.513f, 142.194f, 249.588f},
        {188.915f, 166.750f, 156.384f, 249.537f});
  check("ring-pulse", {169.824f, 154.289f, 150.739f, 249.772f},
        {185.777f, 169.373f, 151.744f, 249.581f},
        {189.842f, 166.608f, 155.788f, 249.513f});
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class ProjectedEffectTests(unittest.TestCase):
    def test_native_means_and_seek_order(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "projected"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, root / "projected-metal.mm", "-x", "objective-c++",
                 "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=90)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
