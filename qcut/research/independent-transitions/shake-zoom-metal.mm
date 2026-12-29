#include "ae-keyframes.hpp"
#include "ae-metal.hpp"
#include "shake-zoom.hpp"

namespace qcut::transitions {
namespace {
struct Sample { float dx, dy, scale; };
struct Shot {
  Sample taps[20];
  float opacity, opaque;
};

double phase(double u, double x1 = .33333333, double x2 = .66666667) {
  if (u < 0 || u >= 1) return std::clamp(u, 0., 1.);
  double lo = 0, hi = 1;
  for (int i = 0; i < 17; ++i) {
    double mid = (lo + hi) / 2;
    if (ae::cubic(0, x1, x2, 1, mid) > u) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

double smooth(double u) {
  return ae::cubic(0, 0, 1, 1, phase(u));
}

Sample sample(double frame, double opacity, const Sampler& image) {
  struct Point { int tick; double x, y; };
  // Center-relative displacement on a 720-unit short edge. The incoming
  // image inherits the vertical shake but gradually loses the lateral movement.
  constexpr Point motion[] = {
      {0, 0, 0}, {15360, -5.79991, 5.71761}, {30720, -.48946, 4.31909}, {40960, 0, 0},
      {51200, -7.86555, -8.25123}, {60200, -4.92958, -18.94529}, {71680, -24.25023, -31.43124},
      {71835, -19.23577, -15.02099}, {75045, -30.32397, -4.34994}, {78415, -26.51708, -7.34385},
      {79595, -7.45073, -11.25646}, {81785, -17.27196, 10.7305}, {85150, -24.0549, -2.39919},
      {90945, 3.75, 8.25}, {96490, 3.9346, -7.47121}, {97280, -9.52863, -91.48915},
      {101420, 7.42236, 58.27861}, {104790, -31.01474, -72.63825}, {107520, 4.7514, -49.02587},
      {111530, -25.70545, 55.99033}, {114895, 6.96476, -8.53793}, {117760, -20.67321, -139.14769},
      {120680, -17.05097, -16.07348}, {123600, 35.14054, -12.31286}, {126515, 21.59538, -25.22256},
      {129435, -19.46703, -24.6164}, {132355, -13.0108, 8.86399}, {135275, -16.45301, -30.82098},
      {138200, 4.28132, -33.49422}, {141115, -16.07476, -8.9073}, {144030, -21.74861, 11.34602},
      {146240, -18.13659, -23.82147}, {148450, -24.25023, -31.43124}, {150660, -30.32397, -4.34994},
      {152865, -26.51708, -7.34385}, {155075, -17.27196, 10.7305}, {156885, -24.0549, -2.39919},
      {160000, 3.75, 8.25}, {162485, 3.9346, -7.47121}, {166745, -9.02082, 5.65394},
      {171010, 5.02306, 3.28691}, {177500, -5.0625, -4.6875}, {183565, 2.93867, -3.13108},
      {189440, -2.05716, -1.73415}, {199680, -7.5, 0}, {209920, -1.30643, 1.78532},
      {220160, -3, 0}, {235520, -1.5, .75}, {256000, 0, 0}};
  const double tick = frame * 5120;
  std::size_t i = 1;
  while (i < std::size(motion) - 1 && tick >= motion[i].tick) ++i;
  const Point a = motion[i - 1], b = motion[i];
  // The ten-interval distance search resolves its final bucket to the ninth
  // sample, smoothstep(.9), until the following key takes over.
  const double t = tick >= motion[std::size(motion) - 1].tick ? 1 :
      std::min(.972, smooth((tick - a.tick) / (b.tick - a.tick)));
  const double unit = std::min(image.width, image.height) / 720.;
  const double scale = ae::cubic(78, 78.00892534, 100, 100, phase((frame - 21) / 24, .0001, .09261082));
  return {float(std::lerp(a.x, b.x, t) * unit * (1 - opacity) / image.width),
          float(std::lerp(a.y, b.y, t) * unit / image.height), float(100 / scale)};
}

NSString* const source = @R"(
struct Sample { float dx, dy, scale; };
struct Shot {
  Sample taps[20];
  float opacity, opaque;
};

kernel void shutter(texture2d<float> a [[texture(0)]], texture2d<float> b [[texture(1)]],
                    texture2d<float, access::write> dst [[texture(2)]],
                    constant Shot& shot [[buffer(0)]], uint2 ij [[thread_position_in_grid]]) {
  if (ij.x >= dst.get_width() || ij.y >= dst.get_height()) return;
  constexpr sampler mirror(coord::normalized, address::mirrored_repeat, filter::linear);
  float2 p = ((float2(ij) + .5f) / float2(dst.get_width(), dst.get_height()) - .5f) * 1.2f;
  float4 behind = 0, front = 0;
  for (int i = 0; i < 20; ++i) {
    Sample t = shot.taps[i];
    float2 q = p - float2(t.dx, t.dy);
    if (!shot.opaque || shot.opacity < 1) behind += a.sample(mirror, .5f + q);
    if (shot.opacity > 0) front += b.sample(mirror, .5f + q * t.scale);
  }
  front *= shot.opacity / 20;
  dst.write(front + behind * ((1 - front.a) / 20), ij);
}

kernel void filterPass(texture2d<float> tex [[texture(0)]],
                       texture2d<float, access::write> dst [[texture(1)]],
                       constant float* params [[buffer(0)]], uint2 ij [[thread_position_in_grid]]) {
  if (ij.x >= dst.get_width() || ij.y >= dst.get_height()) return;
  float2 uv = (float2(ij) + .5f) / float2(dst.get_width(), dst.get_height());
  if (params[2] < 0) {
    dst.write(tex.sample(linear, (uv - .5f) / 1.2f + .5f), ij);
    return;
  }
  float2 step = float2(params[0], params[1]) * .25f;
  constexpr float bell[] = {.153170328f, .144892922f, .122649210f, .092902500f, .062970204f};
  float4 color = tex.read(ij) * (params[2] ? bell[0] : 1.f);
  for (int i = 1; i <= 4; ++i) {
    float2 d = float(i) * step;
    color += (tex.sample(linear, uv - d) + tex.sample(linear, uv + d))
              * (params[2] ? bell[i] : 1.f);
  }
  dst.write(params[2] ? color : color / 9, ij);
}
)";

struct ZoomDevice : ae::Compute {
  id<MTLComputePipelineState> expose, blur;
  ZoomDevice() : Compute(source), expose(compile(@"shutter")), blur(compile(@"filterPass")) {}
};
}  // namespace

struct ShakeZoom::Frames {
  id<MTLTexture> left, right, first, second;

  Frames(id<MTLDevice> device, const Sampler& image) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.width = image.width * 6 / 5;
    desc.height = image.height * 6 / 5;
    desc.storageMode = MTLStorageModePrivate;
    first = [device newTextureWithDescriptor:desc];
    second = [device newTextureWithDescriptor:desc];
    if (!left || !right || !first || !second) throw std::runtime_error("Cannot allocate shake zoom frames");
  }
};

ShakeZoom::ShakeZoom(std::size_t width, std::size_t height) : image_(width, height) {}
ShakeZoom::~ShakeZoom() = default;

void ShakeZoom::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  const bool opaque = inputs_.prepare(a, b);
  @autoreleasepool {
    static const ZoomDevice gpu;
    if (!gpu.expose || !gpu.blur) throw std::runtime_error("Shake zoom needs Metal");
    if (!frames_) frames_ = std::make_unique<Frames>(gpu.device, image_);
    auto& f = *frames_;
    const auto width = image_.width, height = image_.height;
    const auto region = MTLRegionMake2D(0, 0, width, height);

    const double frame = std::round(progress * 1'000'000) / 20'000;
    Shot shot{};
    shot.opacity = smooth((frame - 21) / 3);
    shot.opaque = opaque;
    if (!opaque || shot.opacity < 1) {
      [f.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:width * 4];
    }
    if (shot.opacity > 0) {
      [f.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:width * 4];
    }
    for (unsigned i = 0; i < 20; ++i) shot.taps[i] = sample(frame + i / 20., shot.opacity, image_);
    auto cmd = [gpu.queue commandBuffer];
    auto enc = [cmd computeCommandEncoder];
    if (!enc) throw std::runtime_error("Missing shake zoom encoder");
    [enc setComputePipelineState:gpu.expose];
    [enc setTexture:f.left atIndex:0];
    [enc setTexture:f.right atIndex:1];
    [enc setTexture:f.first atIndex:2];
    [enc setBytes:&shot length:sizeof(shot) atIndex:0];
    ae::Compute::dispatch(enc, f.first.width, f.first.height);

    auto src = f.first, dst = f.second;
    const float unit = std::min(width, height) / 720.f;
    auto pass = [&](float x, float y, float mode) {
      auto filter = [cmd computeCommandEncoder];
      if (!filter) throw std::runtime_error("Missing zoom filter encoder");
      [filter setComputePipelineState:gpu.blur];
      [filter setTexture:src atIndex:0];
      [filter setTexture:dst atIndex:1];
      const float step[]{x * (unit / width), y * (unit / height), mode};
      [filter setBytes:step length:sizeof(step) atIndex:0];
      ae::Compute::dispatch(filter, dst.width, dst.height);
      std::swap(src, dst);
    };
    const double fade = phase((frame - 25) / 5);
    const double gaussian = 30 * smooth((frame - 17) / 2) + 30 * smooth((frame - 21) / 4)
                            - ae::cubic(0, 0, 30, 60, fade);
    if (gaussian > 0) {
      for (int i = 1; i <= 8; i *= 2) pass(0, gaussian / i, 1);
    }
    if (frame >= 19 && frame < 25) {
      // Pulse keys are linear, but their inverse Bezier clock still rounds to 17 bits.
      constexpr double x[]{0, 50, 0, 150, 0, 50, 0};
      constexpr double y[]{0, 0, 100, 0, 100, 0, 0};
      const int index = int(frame) - 19;
      const double fraction = frame - int(frame);
      const double u = phase(fraction, 1. / 6, 5. / 6);
      const double t = ae::cubic(0, 1. / 6, 5. / 6, 1, u);
      const float horizontal = std::lerp(x[index], x[index + 1], t) / 3;
      const float vertical = std::lerp(y[index], y[index + 1], t) / 3;
      // Intermediate RGBA8 rounding makes the order visible at overlapping pulses.
      if (horizontal > 0) {
        for (int i = 0; i < 3; ++i) pass(horizontal, 0, 0);
      }
      if (vertical > 0) {
        for (int i = 0; i < 3; ++i) pass(0, vertical, 0);
      }
    }
    dst = f.left;
    pass(0, 0, -1);
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Shake zoom failed");
    [f.left getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
  }
}
}  // namespace qcut::transitions
