#include "ae-keyframes.hpp"
#include "ae-metal.hpp"
#include "lens-effect.hpp"

namespace qcut::transitions {
namespace {
NSString* const source = @R"(
struct Parameters {
  float op;
  float distortion, spacing, glow;
  float power, magnification, offsetX, offsetY, cosine, sine, scaleX, scaleY, radius, taps;
};

constexpr sampler mirrored(coord::normalized, address::mirrored_repeat, filter::linear);

float mapBand(float y, float amount) {
  constexpr float divisions[] = {-.001f, 355, 588, 770, 880, 969, 1010, 1032, 1076, 1084.001f};
  float line = y * 1084.f;
  float lower = divisions[0];
  for (int i = 1; i <= 9; ++i) {
    float upper = i == 9 ? divisions[9] : mix(120.444f * i, divisions[i], amount);
    if (line < upper) return (i - 1 + (line - lower) / (upper - lower)) / 9.f;
    lower = upper;
  }
  return 1;
}

float4 gaussian(texture2d<float> tex, float2 uv, float2 delta, int taps) {
  float4 sum = tex.sample(linear, uv);
  float norm = 1;
  for (int i = 1; i <= taps; ++i) {
    float x = 2.f * i / taps;
    float weight = exp(-.5f * x * x);
    float2 d = float(i) * delta;
    sum += weight * (tex.sample(mirrored, uv + d) + tex.sample(mirrored, uv - d));
    norm += 2 * weight;
  }
  return sum / norm;
}

float3 highlight(float3 index) {
  return step(51.f, index) * rint(index * (255.f / 63.f)) / 255.f;
}

kernel void lensPass(texture2d<float> tex [[texture(0)]], texture2d<float> other [[texture(1)]],
                     texture2d<float, access::write> dst [[texture(2)]],
                     constant Parameters& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  uint2 extent(dst.get_width(), dst.get_height());
  if (any(xy >= extent)) return;
  float2 size = float2(extent);
  float2 uv = (float2(xy) + .5f) / size;
  float2 unit = min(size.x, size.y) / size;
  float4 c = 0;
  switch (int(p.op)) {
    case 0:
      c = tex.sample(linear, float2(uv.x, mapBand(uv.y, p.distortion)));
      break;
    case 1:
      c = gaussian(tex, uv, float2(0, p.spacing) * unit / 1080.f, 16);
      break;
    case 2: {
      c = tex.read(xy);
      float3 lookup = c.rgb * 63;
      c.rgb = mix(highlight(floor(lookup)), highlight(ceil(lookup)), fract(lookup));
      break;
    }
    case 3:
      c = gaussian(tex, uv, float2(1, 0) * unit / 1080.f, 10);
      break;
    case 5: {
      float2 aspect = size / max(size.x, size.y);
      for (int n = 0; n < 63; ++n) {
        float2 v = (uv - .5f) * aspect;
        uv = .5f + v * pow(1.f + 4.f * dot(v, v), -p.power) / aspect;
      }
      float2 point = ((uv - .5f) * p.magnification - float2(p.offsetX, p.offsetY)) * aspect;
      float2 rotated = point * p.cosine + float2(-point.y, point.x) * p.sine;
      c = tex.sample(mirrored, .5f + rotated / aspect / float2(p.scaleX, p.scaleY));
      break;
    }
    case 6: {
      float amount = p.radius * size.x / 720.f * 1.6f;
      float2 offset = uv - .5f;
      float count = 1.f + amount * 1.6f * length(offset);
      float2 step = offset / size.x * amount * 1.2f / floor(count);
      c = tex.read(xy);
      int taps = min(127, int(ceil(count)) - 1);
      for (int i = 1; i <= taps; ++i) {
        float2 d = step * float(i);
        c += tex.sample(linear, uv + d) + tex.sample(linear, uv - d);
      }
      c /= float(taps * 2 + 1);
      break;
    }
    case 7:
    case 8: {
      float2 delta = (int(p.op) == 7 ? float2(1, 0) : float2(0, 1)) * unit / 720.f;
      c = pow(tex.read(xy), 2.2f);
      float norm = 1;
      for (int i = 1; i <= int(p.taps); ++i) {
        float x = i * 3.75f / p.taps;
        float weight = exp(-.5f * x * x);
        float2 d = delta * float(i);
        c += weight * (pow(tex.sample(linear, uv + d), 2.2f) + pow(tex.sample(linear, uv - d), 2.2f));
        norm += 2 * weight;
      }
      c = pow(c / norm, 1.f / 2.2f);
      break;
    }
    case 4:
      c = other.read(xy);
      c.rgb += p.glow * gaussian(tex, uv, float2(0, 1) * unit / 1080.f, 10).rgb;
      break;
  }
  dst.write(c, xy);
}
)";

struct Parameters {
  float op;
  float distortion, spacing, glow;
  float power, magnification, offsetX, offsetY, cosine, sine, scaleX, scaleY, radius, taps;
};

struct LensDevice : ae::Compute {
  id<MTLComputePipelineState> apply;
  LensDevice() : Compute(source), apply(compile(@"lensPass")) {}
};

// Both compositions use an inverse time tolerance of 1e-4.
double ramp(double frame, double start, double end, ae::Easing e) {
  if (frame < start) return 0;
  if (frame >= end) return 1;
  const double fraction = (frame - start) / (end - start);
  double lo = 0, hi = 1;
  for (int i = 0; i < 14; ++i) {
    double mid = (lo + hi) / 2;
    if (ae::cubic(0, e.x1, e.x2, 1, mid) > fraction) hi = mid;
    else lo = mid;
  }
  return ae::cubic(0, e.y1, e.y2, 1, (lo + hi) / 2);
}

enum class Step { Warp, Streak, Mask, Soften, Add, Lens, Radial, BlurX, BlurY };

Parameters streak(double t) {
  Parameters p{};
  p.distortion = ramp(1 - std::abs(t * 2 - 1), 0, 1, {.224558976, .049081592, .920820776, .005608334});
  const double f = 19 * t;
  auto pulse = [&](double lead) {
    return f < 9 ? ramp(f, 0, 9, {lead,0, .66666667, 1})
                 : 1 - ramp(f, 9, 19, {.33333333, 0, .66666667, 1});
  };
  p.spacing = 150. / 256 * .6 * pulse(.700673925);
  p.glow = .54 * pulse(.729643166);
  return p;
}

Parameters pull(double t, bool left) {
  const double f = t * 30;
  auto ease = [&](double start, double end, ae::Easing e) { return ramp(f, start, end, e); };
  const double fov = 110 * (left ? ease(0, 9, {.710847537, 0, .731087767, 1})
                                 : 1 - ease(8, 21, {.33333333, 0, 0, 1}));
  const double first = ease(0, 5, {.333333, 0, .314938, 1});
  const double second = ease(5, 12, {.333333, 0, .342155, .984167});
  const double third = ease(12, 21, {.333333, 0, .174665, 1});
  auto offset = [&](double a, double b) {
    return ((a - 640) * (first - second) + (b - 640) * (second - third)) / 1280;
  };
  auto scale = [&](double a, double b, ae::Easing rise, ae::Easing fall, ae::Easing settle) {
    return 1 + ((a - 100) * ease(0, 5,rise) + (b - a) * ease(5, 18,fall)
                  + (100 - b) * ease(18, 29,settle)) / 100;
  };
  constexpr ae::Easing smooth{.33333333, 0, .66666667, 1};
  const double angle = 2 * ease(0, 4,smooth) - 4 * ease(4, 10,smooth)
      + 2.017119 * ease(10, 18, {.410795915, 0, .387404386, .840995321})
      - .017119 * ease(18, 29, {.216569431, -9.232583807, .654950456, -2.491683928});
  Parameters p{};
  p.power = std::pow(fov * (9. / 16) * .85 * .0059375, left ? 3. : 3.5);
  p.magnification = 1 + (left ? (fov - 10) * (fov - 10) / 9000 * smoothStep(0, 20, fov) : 0);
  p.offsetX = offset(670.131948406, 619.870887393);
  // Source UVs count upward, so both the Y offset and angle change sign.
  p.offsetY = -offset(645.333438796, 629.59572222);
  p.cosine = std::cos(angle * 3.1415926 / 180);
  p.sine = -std::sin(angle * 3.1415926 / 180);
  p.scaleX = scale(124.173118, 99.913596841,
      {.239891426, 0, .781255198, .402385728},
      {.116318072, -.823292594, .035769512, .890361541},
      {.308012496, -8.320555753, .66666667, 1});
  p.scaleY = scale(115, 97.471218176,
      {.239891426, 0, .786793156, .159424026},
      {.263721211, -2.31330962, .076726792, 1.313019609},
      {.304475186, .605456468, .66666667, 1});
  p.radius = 50 * (ease(0, 9, {1, 0, .66666667, 1}) - ease(9, 21, {.123754466, 0, 0, 1}));
  p.taps = std::floor(5 * (ease(4, 9, {.78525372, 0, .66666667, 1}) - ease(9, 16, {.33333333, 0, .098601112, 1})));
  return p;
}
}  // namespace

struct LensEffect::Frames {
  id<MTLTexture> first, second, third;
  Frames(id<MTLDevice> device, const Sampler& image, bool needsThird) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    first = [device newTextureWithDescriptor:desc];
    second = [device newTextureWithDescriptor:desc];
    if (needsThird) third = [device newTextureWithDescriptor:desc];
    if (!first || !second || (needsThird && !third)) throw std::runtime_error("Cannot allocate lens textures");
  }
};

LensEffect::LensEffect(std::size_t width, std::size_t height, std::string_view preset)
    : pull_(preset == "lens-pull"), image_(width, height) {
  if (!pull_ && preset != "vertical-glow") throw std::invalid_argument("Unknown lens effect");
}
LensEffect::~LensEffect() = default;

void LensEffect::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const LensDevice gpu;
    if (!gpu.apply) throw std::runtime_error("Lens effect needs Metal");
    if (!frames_) frames_ = std::make_unique<Frames>(gpu.device, image_, !pull_);
    auto& f = *frames_;
    const auto width = image_.width, height = image_.height;
    const auto region = MTLRegionMake2D(0, 0, width, height);
    const double t = timeProgress(progress);
    const bool left = pull_ ? t < 9.5 / 30. : t <= .5;
    [f.first replaceRegion:region mipmapLevel:0 withBytes:(left ? a : b).data() bytesPerRow:width * 4];
    auto cmd = [gpu.queue commandBuffer];
    Parameters p = pull_ ? pull(t, left) : streak(t);
    auto run = [&](Step op, id<MTLTexture> src, id<MTLTexture> dst, id<MTLTexture> other = nil) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Missing lens encoder");
      [enc setComputePipelineState:gpu.apply];
      [enc setTexture:src atIndex:0];
      [enc setTexture:other ? other : src atIndex:1];
      [enc setTexture:dst atIndex:2];
      p.op = float(op);
      [enc setBytes:&p length:sizeof(p) atIndex:0];
      ae::Compute::dispatch(enc, width, height);
    };

    if (pull_) {
      run(Step::Lens, f.first, f.second);
      run(Step::Radial, f.second, f.first);
      if (p.taps > 0) {
        run(Step::BlurX, f.first, f.second);
        run(Step::BlurY, f.second, f.first);
      }
    } else {
      run(Step::Warp, f.first, f.second);
      run(Step::Mask, f.second, f.first);
      run(Step::Soften, f.first, f.third);
      run(Step::Add, f.third, f.first, f.second);
      p.spacing *= 16;
      run(Step::Streak, f.first, f.second);
      p.spacing /= 16;
      run(Step::Streak, f.second, f.first);
    }
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Lens rendering failed");
    [f.first getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
  }
}
}  // namespace qcut::transitions
