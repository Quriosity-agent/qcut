#pragma once

#import <AppKit/AppKit.h>
#import <Metal/Metal.h>

#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <unistd.h>

namespace jianying_probe {

// The macOS player leaves ETC2 color tables empty. Stage decoded aliases
// separately so neither the installed package nor the engine is modified.
class TransitionTextureView {
  using Path = std::filesystem::path;

  struct Scratch {
    Path root;
    ~Scratch() {
      if (root.empty()) return;
      std::error_code error;
      std::filesystem::remove_all(root, error);
    }
  } scratch_;
  Path package_;

  static void require(bool ok) {
    if (!ok) throw std::runtime_error("Unable to prepare ETC2 transition textures");
  }

  static std::string read(const Path& file, std::size_t limit) {
    const auto size = std::filesystem::file_size(file);
    require(size > 0 && size <= limit);
    std::string data(size, '\0');
    std::ifstream input(file, std::ios::binary);
    require(bool(input.read(data.data(), data.size())) && input.peek() == EOF);
    return data;
  }

  static void aliasExtensions(const Path& file, std::size_t expected) {
    auto body = read(file, 1024 * 1024);
    std::size_t count = 0;
    // Equal length preserves the offsets in the material's string table.
    for (auto i = body.find(".pkm"); i != std::string::npos; i = body.find(".pkm", i + 4)) {
      body.replace(i, 4, ".png");
      ++count;
    }
    require(count == expected);
    std::ofstream output(file, std::ios::binary | std::ios::trunc);
    output.write(body.data(), body.size());
    output.close();
    require(bool(output));
  }

  class Decoder {
    id<MTLDevice> device_ = MTLCreateSystemDefaultDevice();
    id<MTLCommandQueue> queue_ = [device_ newCommandQueue];
    id<MTLComputePipelineState> pipeline_;

   public:
    Decoder() {
      require(queue_ && [device_ supportsFamily:MTLGPUFamilyApple1]);
      NSString* source = @R"(
        #include <metal_stdlib>
        using namespace metal;
        kernel void decode(texture2d<float, access::read> plate [[texture(0)]],
                           device uchar4* rgba [[buffer(0)]], uint2 p [[thread_position_in_grid]]) {
          rgba[p.y * plate.get_width() + p.x] = uchar4(rint(255.f * plate.read(p)));
        }
      )";
      NSError* error = nil;
      auto library = [device_ newLibraryWithSource:source options:nil error:&error];
      auto function = [library newFunctionWithName:@"decode"];
      require(function != nil);
      pipeline_ = [device_ newComputePipelineStateWithFunction:function error:&error];
      require(pipeline_ != nil);
    }

    void convert(Path file, int width, int height) const {
      @autoreleasepool {
        const int w = (width + 3) & ~3, h = (height + 3) & ~3;
        const auto bytes = read(file, 16 + w * h);
        const auto* data = reinterpret_cast<const std::uint8_t*>(bytes.data());
        const auto u16 = [data](int i) { return (data[i] << 8) | data[i + 1]; };
        require(bytes.size() == std::size_t(16 + w * h) && !std::memcmp(data, "PKM 20", 6) &&
                u16(6) == 3 && u16(8) == w && u16(10) == h && u16(12) == width && u16(14) == height);
        auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatEAC_RGBA8
                                                                       width:w height:h mipmapped:NO];
        desc.usage = MTLTextureUsageShaderRead;
        desc.storageMode = MTLStorageModeShared;
        auto plate = [device_ newTextureWithDescriptor:desc];
        auto rgba = [device_ newBufferWithLength:w * h * 4 options:MTLResourceStorageModeShared];
        require(plate && rgba);
        [plate replaceRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0 withBytes:data + 16 bytesPerRow:w * 4];
        auto commands = [queue_ commandBuffer];
        auto encoder = [commands computeCommandEncoder];
        require(encoder != nil);
        [encoder setComputePipelineState:pipeline_];
        [encoder setTexture:plate atIndex:0];
        [encoder setBuffer:rgba offset:0 atIndex:0];
        [encoder dispatchThreadgroups:MTLSizeMake(w / 4, h / 4, 1)
                 threadsPerThreadgroup:MTLSizeMake(4, 4, 1)];
        [encoder endEncoding];
        [commands commit];
        [commands waitUntilCompleted];
        require(commands.status == MTLCommandBufferStatusCompleted);

        // Leave alpha straight for the player's PNG loader and exclude block padding.
        auto bitmap = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:nullptr
            pixelsWide:width pixelsHigh:height bitsPerSample:8 samplesPerPixel:4
            hasAlpha:YES isPlanar:NO colorSpaceName:NSDeviceRGBColorSpace
            bitmapFormat:NSBitmapFormatAlphaNonpremultiplied bytesPerRow:w * 4 bitsPerPixel:32];
        require(bitmap.bitmapData != nullptr);
        std::memcpy(bitmap.bitmapData, rgba.contents, w * height * 4);
        auto png = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
        NSString* output = [NSString stringWithUTF8String:file.replace_extension(".png").c_str()];
        require(png && output && [png writeToFile:output atomically:YES]);
      }
    }
  };

  void stage(const Path& original) {
    namespace fs = std::filesystem;
    const auto source = fs::canonical(original);
    auto pattern = (fs::temp_directory_path() / "qcut-transition-XXXXXX").string();
    require(mkdtemp(pattern.data()) != nullptr);
    scratch_.root = pattern;
    const auto relative = fs::relative(scratch_.root, source);
    require(!relative.empty() && *relative.begin() == "..");
    package_ = scratch_.root / "package";
    fs::create_directory(package_);
    for (const auto& entry : fs::recursive_directory_iterator(source)) {
      const auto target = package_ / entry.path().lexically_relative(source);
      const auto type = entry.symlink_status().type();
      if (type == fs::file_type::directory) {
        fs::create_directory(target);
      } else {
        require(type == fs::file_type::regular);
        fs::copy_file(entry.path(), target);
      }
    }
  }

 public:
  TransitionTextureView(const TransitionTextureView&) = delete;
  TransitionTextureView& operator=(const TransitionTextureView&) = delete;

  explicit TransitionTextureView(const Path& original) : package_(original) {
    const auto mode = std::getenv("JY_TRANSITION_TEXTURE_MODE");
    if (!mode || !*mode) return;
    if (std::string_view(mode) != "thermal-etc2") {
      throw std::runtime_error("JY_TRANSITION_TEXTURE_MODE must be thermal-etc2");
    }
    stage(original);
    const auto feature = package_ / "AmazingFeature";
    const auto images = feature / "image";
    Decoder decoder;
    decoder.convert(images / "color.pkm", 2000, 1);
    decoder.convert(images / "colorsucai.pkm", 31, 445);
    struct Ratio { const char* name; int width, height; };
    constexpr Ratio ratios[] = {{"1-1", 703, 21}, {"3-4", 703, 21}, {"4-3", 943, 23},
                                {"9-16", 703, 21}, {"16-9", 1225, 23}};
    for (const auto& [name, width, height] : ratios) {
      for (const char* suffix : {"A.pkm", "B.pkm"}) {
        decoder.convert(images / "back" / name / (std::string(name) + suffix), width, height);
      }
    }
    aliasExtensions(feature / "lua/AnimScript.lua", 2);
    aliasExtensions(feature / "material/select.material", 3);
  }
  [[nodiscard]] const Path& path() const { return package_; }
};
}  // namespace jianying_probe
