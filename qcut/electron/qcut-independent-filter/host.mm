#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <mach-o/dyld.h>
#include <algorithm>
#include <cmath>
#include <cerrno>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>
#include <unistd.h>
#include "fog-shader-source.h"
#include "graph-plan.h"

struct Parameters { float width; float height; float strength; uint32_t stage; float seconds; };
struct FrameHeader { uint32_t width; uint32_t height; float strength; };
struct GraphConfig { uint32_t kind; uint32_t alphaWeighted; float corner; uint32_t overlayWidth; uint32_t overlayHeight; uint32_t detailVariant; };
struct DualConfig { float backgroundStrength; float skinStrength; uint32_t sampling; uint32_t clampAlpha; float sharpen; uint32_t skinSize; };
struct MaskHeader { uint32_t width; uint32_t height; };
static_assert(sizeof(DualConfig) == 24);
static_assert(sizeof(GraphConfig) == 24);
static_assert(sizeof(Parameters) == 20);
static_assert(sizeof(FrameHeader) == 12);

bool readExact(void* target, size_t length, bool allowEof = false) {
    size_t offset = 0;
    while (offset < length) {
        const auto count = ::read(STDIN_FILENO, static_cast<char*>(target) + offset, length - offset);
        if (count < 0 && errno == EINTR) continue;
        if (count < 0) throw std::runtime_error("Input stream failed");
        if (count == 0) {
            if (allowEof && offset == 0) return false;
            throw std::runtime_error("Truncated input frame");
        }
        offset += static_cast<size_t>(count);
    }
    return true;
}

void writeExact(const void* source, size_t length) {
    size_t offset = 0;
    while (offset < length) {
        const auto count = ::write(STDOUT_FILENO, static_cast<const char*>(source) + offset, length - offset);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) throw std::runtime_error("Output stream closed");
        offset += static_cast<size_t>(count);
    }
}

id<MTLTexture> makeTexture(id<MTLDevice> device, size_t width, size_t height) {
    auto descriptor = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
        width:width height:height mipmapped:NO];
    descriptor.storageMode = MTLStorageModeShared;
    descriptor.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    auto texture = [device newTextureWithDescriptor:descriptor];
    if (!texture) throw std::runtime_error("Metal texture allocation failed");
    return texture;
}

static std::vector<float> readCube(size_t size) {
    std::vector<float> values(size * size * size * 4);
    readExact(values.data(), values.size() * sizeof(float));
    return values;
}

static id<MTLTexture> makeCube(id<MTLDevice> device, const std::vector<float>& values, size_t size, bool halfPrecision) {
    auto descriptor = [MTLTextureDescriptor new];
    descriptor.textureType = MTLTextureType3D;
    descriptor.pixelFormat = halfPrecision ? MTLPixelFormatRGBA16Float : MTLPixelFormatRGBA32Float;
    descriptor.width = descriptor.height = descriptor.depth = size;
    descriptor.storageMode = MTLStorageModeShared;
    descriptor.usage = MTLTextureUsageShaderRead;
    auto result = [device newTextureWithDescriptor:descriptor];
    if (!result) throw std::runtime_error("Metal cube allocation failed");
    std::vector<__fp16> packed;
    const void* pixels = values.data();
    if (halfPrecision) {
        packed.assign(values.begin(), values.end());
        pixels = packed.data();
    }
    const size_t row = size * 4 * (halfPrecision ? sizeof(__fp16) : sizeof(float));
    [result replaceRegion:MTLRegionMake3D(0, 0, 0, size, size, size) mipmapLevel:0 slice:0
        withBytes:pixels bytesPerRow:row bytesPerImage:row * size];
    return result;
}

// The original 64 blue slices form an 8×8 atlas. A 3D sampler rounds the blue interpolation differently.
static id<MTLTexture> makeAtlas(id<MTLDevice> device, const std::vector<float>& values) {
    std::vector<uint8_t> bytes(512 * 512 * 4);
    for (size_t z = 0; z < 64; ++z) {
        for (size_t y = 0; y < 64; ++y) {
            const auto* row = values.data() + (z * 64 + y) * 64 * 4;
            auto* target = bytes.data() + ((z / 8 * 64 + y) * 512 + z % 8 * 64) * 4;
            for (size_t i = 0; i < 64 * 4; ++i)
                target[i] = uint8_t(std::round(std::clamp(row[i], 0.0f, 1.0f) * 255.0f));
        }
    }
    auto texture = makeTexture(device, 512, 512);
    [texture replaceRegion:MTLRegionMake2D(0, 0, 512, 512) mipmapLevel:0
        withBytes:bytes.data() bytesPerRow:512 * 4];
    return texture;
}

int main(int argc, const char* argv[]) {
    @autoreleasepool {
        try {
            const bool graphMode = argc == 3 && std::string(argv[1]) == "--graph";
            const bool cubeMode = graphMode || (argc == 3 && std::string(argv[1]) == "--cube");
            const int cubeSize = cubeMode ? std::stoi(argv[2]) : 0;
            if ((argc != 1 && !cubeMode) || (cubeMode && (cubeSize < 2 || cubeSize > 65)))
                throw std::runtime_error("Invalid cube configuration");
            auto device = MTLCreateSystemDefaultDevice();
            if (!device) throw std::runtime_error("No Metal device available");
            NSError* error = nil;
            auto options = [MTLCompileOptions new];
            options.fastMathEnabled = YES;
            auto library = [device newLibraryWithSource:[NSString stringWithUTF8String:kFogShaderSource]
                options:options error:&error];
            if (!library) throw std::runtime_error(error.localizedDescription.UTF8String);
            auto descriptor = [MTLRenderPipelineDescriptor new];
            descriptor.vertexFunction = [library newFunctionWithName:@"fullFrame"];
            NSString *shader = graphMode ? @"graphFrame" : cubeMode ? @"cubeFrame" : @"filterFrame";
            descriptor.colorAttachments[0].pixelFormat = MTLPixelFormatRGBA8Unorm;
            descriptor.colorAttachments[0].blendingEnabled = NO;
            auto samplerDescriptor = [MTLSamplerDescriptor new];
            samplerDescriptor.minFilter = MTLSamplerMinMagFilterLinear;
            samplerDescriptor.magFilter = MTLSamplerMinMagFilterLinear;
            samplerDescriptor.sAddressMode = MTLSamplerAddressModeClampToEdge;
            samplerDescriptor.tAddressMode = MTLSamplerAddressModeClampToEdge;
            samplerDescriptor.rAddressMode = MTLSamplerAddressModeClampToEdge;
            auto sampler = [device newSamplerStateWithDescriptor:samplerDescriptor];
            auto queue = [device newCommandQueue];
            GraphConfig graph{};
            constexpr uint32_t steamSide = 900;
            if (graphMode) readExact(&graph, sizeof(graph));
            const bool dualMode = graphMode && graph.kind == 11;
            const bool polarizer = graphMode && graph.kind == 18;
            const bool masked = dualMode || polarizer;
            const bool dualGrain = dualMode && graph.detailVariant == 64;
            if (graphMode) {
                const bool light = graph.kind == 11 && isDualSoftLight(graph.detailVariant);
                const bool corner = graph.kind == 11 && graph.detailVariant && !light && !dualGrain;
                const bool paper = graph.kind == 14;
                const bool useOverlay = graph.kind==20 || paper || graph.kind == 13 || graph.kind == 2 || (corner && (graph.detailVariant & 8));
                if (corner && ((graph.detailVariant != 3 && graph.detailVariant != 9 && graph.detailVariant != 11 && graph.detailVariant != 15 && graph.detailVariant != 27) ||
                    (useOverlay && (graph.overlayWidth != 720 || graph.overlayHeight != 720))))
                    throw std::runtime_error("Invalid corner stages");
                if (graph.kind == 13 && (graph.overlayWidth != 512 || graph.overlayHeight != 512 || cubeSize != 64))
                    throw std::runtime_error("Expected a pair of 64-level LUTs");
                if (paper && (graph.overlayWidth != 800 || graph.overlayHeight != 800 || cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid paper soft light graph");
                if (graph.kind == 15 && (cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid steam graph");
                if (graph.kind == 16 && (cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid vinyl grain graph");
                if (graph.kind == 17 && (cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid paradise film graph");
                if (polarizer && (cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid polarizer graph");
                if (graph.kind == 20 && (cubeSize != 64 || graph.alphaWeighted || graph.overlayWidth != 512 || graph.overlayHeight != 512))
                    throw std::runtime_error("Invalid atmospheric blur atlases");
                if (graph.kind == 21 && (cubeSize != 64 || graph.alphaWeighted))
                    throw std::runtime_error("Invalid vintage detail graph");
                if ((graph.kind > 18 && graph.kind != 20 && graph.kind != 21) || graph.alphaWeighted > 1 || !std::isfinite(graph.corner) ||
                    graph.corner < 0 || graph.corner > 1 || (!corner && !light && !dualGrain && graph.detailVariant > 2) ||
                    (graph.kind == 0 && graph.detailVariant && (graph.detailVariant != 1 || graph.alphaWeighted || cubeSize != 64)) ||
                    (graph.kind != 0 && graph.kind != 4 && !corner && !light && !dualGrain && graph.detailVariant) ||
                    graph.overlayWidth > 4096 || graph.overlayHeight > 4096 ||
                    (useOverlay && (!graph.overlayWidth || !graph.overlayHeight)) ||
                    (!useOverlay && (graph.overlayWidth || graph.overlayHeight)))
                    throw std::runtime_error("Invalid independent graph configuration");
            }
            const bool animatedGrain = dualGrain || (graphMode && graph.kind == 16) ||
                                       (dualMode && graph.detailVariant == 27);
            const bool steam = graphMode && graph.kind == 15;
            id<MTLTexture> highlights = nil;
            id<MTLTexture> vinylAtlas = nil;
            id<MTLTexture> lut;
            id<MTLTexture> skinLut;
            id<MTLTexture> skinMask;
            DualConfig dual{};
            if (cubeMode) {
                auto values = readCube(cubeSize);
                if (dualMode) {
                    readExact(&dual, sizeof(dual));
                    if (!std::isfinite(dual.backgroundStrength) || !std::isfinite(dual.skinStrength) ||
                        dual.backgroundStrength < 0 || dual.backgroundStrength > 1 ||
                        dual.skinStrength < 0 || dual.skinStrength > 1 || dual.sampling > 2 || dual.clampAlpha > 1 ||
                        !std::isfinite(dual.sharpen) || dual.sharpen < 0 || dual.sharpen > 1 ||
                        dual.skinSize < 2 || dual.skinSize > 65)
                        throw std::runtime_error("Invalid dual LUT configuration");
                    auto skin = readCube(dual.skinSize);
                    const bool atlas = dual.sampling && cubeSize == 64 && dual.skinSize == 64;
                    const bool light = isDualSoftLight(graph.detailVariant);
                    if (dualGrain && (dual.sampling || !graph.alphaWeighted || dual.clampAlpha || dual.sharpen ||
                                      cubeSize != 64 || dual.skinSize != 64 || dual.backgroundStrength != 1 || dual.skinStrength != 1))
                        throw std::runtime_error("Invalid dual grain graph");
                    if (!dualGrain && graph.detailVariant && (!atlas || dual.sampling != (light ? 2u : 1u) || dual.sharpen != 0))
                        throw std::runtime_error("Expected two 64-level tiled LUTs");
                    shader = dualGrain ? @"dualFrame" : light ? @"dualLightFrame" : graph.detailVariant ? @"dualCornerFrame" :
                        atlas ? @"dualAtlasFrame" : @"dualFrame";
                    if (atlas) {
                        lut = makeAtlas(device, values);
                        skinLut = makeAtlas(device, skin);
                    } else {
                        lut = makeCube(device, values, cubeSize, dual.sampling == 0);
                        skinLut = makeCube(device, skin, dual.skinSize, dual.sampling == 0);
                    }
                } else if (polarizer) {
                    shader = @"polarizerFrame";
                    lut = makeAtlas(device, values);
                    highlights = makeAtlas(device, readCube(cubeSize));
                    skinLut = makeAtlas(device, readCube(cubeSize));
                } else if (graph.kind == 17) {
                    descriptor.vertexFunction = [library newFunctionWithName:@"paradiseVertex"];
                    shader = @"paradiseFrame";
                    lut = makeAtlas(device, values);
                } else if (graph.kind == 21) {
                    descriptor.vertexFunction = [library newFunctionWithName:@"vintageVertex"];
                    shader = @"vintageFrame";
                    lut = makeAtlas(device, values);
                } else if (graph.kind == 20) {
                    shader = @"atmosphericFrame";
                    lut = makeAtlas(device, values);
                } else if (graph.kind == 14 || steam) {
                    shader = steam ? @"steamFrame" : @"paperSoftLightFrame";
                    lut = makeAtlas(device, values);
                } else {
                    if (graph.kind == 16) {
                        vinylAtlas = makeAtlas(device, values);
                        // graphFrame still requires a bound volume even when sampling the atlas.
                        lut = makeCube(device, std::vector<float>(2 * 2 * 2 * 4), 2, false);
                    } else {
                        lut = makeCube(device, values, cubeSize, graph.kind == 0 && graph.detailVariant == 1);
                    }
                }
            } else {
                std::vector<uint8_t> bytes(512 * 512 * 4);
                readExact(bytes.data(), bytes.size());
                lut = makeTexture(device, 512, 512);
                [lut replaceRegion:MTLRegionMake2D(0, 0, 512, 512) mipmapLevel:0
                    withBytes:bytes.data() bytesPerRow:512 * 4];
            }
            descriptor.fragmentFunction = [library newFunctionWithName:shader];
            auto pipeline = [device newRenderPipelineStateWithDescriptor:descriptor error:&error];
            if (!pipeline) throw std::runtime_error(error.localizedDescription.UTF8String);
            const uint32_t defaultSide = steam ? steamSide : 1;
            id<MTLTexture> overlay = vinylAtlas ? vinylAtlas : makeTexture(device, graph.overlayWidth ? graph.overlayWidth : defaultSide,
                                                graph.overlayHeight ? graph.overlayHeight : defaultSide);
            std::vector<uint8_t> steamPixels(steam ? steamSide * steamSide * 4 : 0);
            id<MTLTexture> paradiseImages[3] = {};
            if (graphMode && graph.kind == 17) {
                constexpr uint32_t sides[] = {360, 300, 512};
                for (size_t i = 0; i < std::size(sides); ++i) {
                    const auto side = sides[i];
                    std::vector<uint8_t> image(side * side * 4);
                    readExact(image.data(), image.size());
                    auto tex = makeTexture(device, side, side);
                    [tex replaceRegion:MTLRegionMake2D(0, 0, side, side) mipmapLevel:0
                        withBytes:image.data() bytesPerRow:side * 4];
                    paradiseImages[i] = tex;
                }
            }
            if (graphMode && graph.overlayWidth) {
                std::vector<uint8_t> overlayBytes(size_t(graph.overlayWidth) * graph.overlayHeight * 4);
                readExact(overlayBytes.data(), overlayBytes.size());
                [overlay replaceRegion:MTLRegionMake2D(0, 0, graph.overlayWidth, graph.overlayHeight) mipmapLevel:0
                    withBytes:overlayBytes.data() bytesPerRow:graph.overlayWidth * 4];
            }
            for (uint32_t index = 0; index < _dyld_image_count(); ++index) {
                const std::string image(_dyld_get_image_name(index));
                if (image.find("libcccreator") != std::string::npos || image.find("libAGFX") != std::string::npos ||
                    image.find("PrivateRuntimes") != std::string::npos || image.find("VideoFusion") != std::string::npos)
                    throw std::runtime_error("Unexpected third-party renderer loaded");
            }
            std::cerr << (graphMode ? "qcut-metal-graph-v1" : cubeMode ? "qcut-metal-lut-v1" : "qcut-metal-fog-v1") << " ready; device=" << device.name.UTF8String << "; jianyingLibraries=0\n";
            const uint32_t ready = animatedGrain ? 0x51464d35 : steam ? 0x51464d34 : masked ? 0x51464d33 : 0x51464d31;
            writeExact(&ready, sizeof(ready));
            uint32_t lastWidth = 0, lastHeight = 0;
            id<MTLTexture> original;
            id<MTLTexture> stages[17];
            std::vector<GraphStage> plan;
            while (true) {
                @autoreleasepool {
                    FrameHeader header;
                    if (!readExact(&header, sizeof(header), true)) break;
                    const size_t pixels = size_t(header.width) * header.height;
                    if (!header.width || !header.height || header.width > 4096 || header.height > 4096 ||
                        pixels > 1920 * 1080 || !std::isfinite(header.strength) || header.strength < 0 || header.strength > 1)
                        throw std::runtime_error("Invalid frame dimensions or intensity (maximum 1080p)");
                    std::vector<uint8_t> bytes(pixels * 4);
                    readExact(bytes.data(), bytes.size());
                    if (masked) {
                        MaskHeader maskHeader;
                        readExact(&maskHeader, sizeof(maskHeader));
                        if (!maskHeader.width || !maskHeader.height || maskHeader.width > 2048 || maskHeader.height > 2048)
                            throw std::runtime_error("Invalid skin mask dimensions");
                        std::vector<uint8_t> maskBytes(size_t(maskHeader.width) * maskHeader.height);
                        readExact(maskBytes.data(), maskBytes.size());
                        if (!skinMask || skinMask.width != maskHeader.width || skinMask.height != maskHeader.height) {
                            auto maskDescriptor = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatR8Unorm
                                width:maskHeader.width height:maskHeader.height mipmapped:NO];
                            maskDescriptor.storageMode = MTLStorageModeShared;
                            maskDescriptor.usage = MTLTextureUsageShaderRead;
                            skinMask = [device newTextureWithDescriptor:maskDescriptor];
                            if (!skinMask) throw std::runtime_error("Metal mask allocation failed");
                        }
                        [skinMask replaceRegion:MTLRegionMake2D(0, 0, maskHeader.width, maskHeader.height) mipmapLevel:0
                            withBytes:maskBytes.data() bytesPerRow:maskHeader.width];
                    }
                    float seconds = 0;
                    if (animatedGrain) {
                        readExact(&seconds, sizeof(seconds));
                        if (!std::isfinite(seconds) || seconds < 0)
                            throw std::runtime_error("Invalid grain time");
                    }
                    if (header.strength == 0) {
                        writeExact(bytes.data(), bytes.size());
                        continue;
                    }
                    if (steam) {
                        readExact(steamPixels.data(), steamPixels.size());
                        [overlay replaceRegion:MTLRegionMake2D(0, 0, steamSide, steamSide) mipmapLevel:0
                            withBytes:steamPixels.data() bytesPerRow:steamSide * 4];
                    }
                    if (header.width != lastWidth || header.height != lastHeight) {
                        original = makeTexture(device, header.width, header.height);
                        plan = makeGraphPlan(graphMode ? graph.kind : cubeMode ? 0 : 6,
                            graph.detailVariant, header.width, header.height, dual.sharpen > 0);
                        if (plan.size() > std::size(stages)) throw std::runtime_error("Too many graph stages");
                        for (size_t index = 0; index < plan.size(); ++index) {
                            const auto& pass = plan[index];
                            if (pass.reuse < 0) {
                                stages[index] = makeTexture(device, pass.width, pass.height);
                                continue;
                            }
                            if (size_t(pass.reuse) >= index || plan[pass.reuse].width != pass.width ||
                                plan[pass.reuse].height != pass.height)
                                throw std::runtime_error("Incompatible render target");
                            stages[index] = stages[pass.reuse];
                        }
                        lastWidth = header.width; lastHeight = header.height;
                    }
                    [original replaceRegion:MTLRegionMake2D(0, 0, header.width, header.height) mipmapLevel:0
                        withBytes:bytes.data() bytesPerRow:header.width * 4];
                    auto command = [queue commandBuffer];
                    for (uint32_t index = 0; index < plan.size(); ++index) {
                        const auto& stage = plan[index];
                        auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
                        pass.colorAttachments[0].texture = stages[index];
                        pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
                        pass.colorAttachments[0].storeAction = MTLStoreActionStore;
                        auto encoder = [command renderCommandEncoderWithDescriptor:pass];
                        [encoder setRenderPipelineState:pipeline];
                        [encoder setViewport:MTLViewport{0, 0, double(stages[index].width), double(stages[index].height), 0, 1}];
                        [encoder setCullMode:MTLCullModeNone];
                        // Swing serializes intensity to six decimals before applying the grain gain.
                        const float strength = graph.kind == 16 && index == 5
                            ? float(std::round(double(header.strength) * 1e6) * 0.7 / 1e6)
                            : header.strength;
                        const Parameters params = {stage.sampleWidth, stage.sampleHeight, strength, index, seconds};
                        if (graph.kind == 21) [encoder setVertexBytes:&params length:sizeof(params) atIndex:0];
                        [encoder setFragmentBytes:&params length:sizeof(params) atIndex:0];
                        [encoder setFragmentTexture:(graphMode ? (stage.source < 0 ? original : stages[stage.source]) :
                            (index == 0 || index == 2 ? original : stages[index - 1])) atIndex:0];
                        [encoder setFragmentTexture:(!graphMode && index == 2 ? stages[1] : lut) atIndex:1];
                        if (graphMode) {
                            [encoder setFragmentBytes:&graph length:sizeof(graph) atIndex:1];
                            id<MTLTexture> layer = stage.overlay < 0 ? overlay : stages[stage.overlay];
                            if (polarizer) layer = highlights;
                            if (graph.kind == 17) layer = paradiseImages[index == 1 ? 0 : index == 7 ? 1 : 2];
                            [encoder setFragmentTexture:layer atIndex:2];
                            [encoder setFragmentTexture:(stage.base < 0 ? original : stages[stage.base]) atIndex:3];
                        }
                        if (masked) {
                            [encoder setFragmentBytes:&dual length:sizeof(dual) atIndex:2];
                            [encoder setFragmentTexture:skinLut atIndex:4];
                            [encoder setFragmentTexture:skinMask atIndex:5];
                        }
                        [encoder setFragmentSamplerState:sampler atIndex:0];
                        [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
                        [encoder endEncoding];
                    }
                    [command commit]; [command waitUntilCompleted];
                    if (command.status != MTLCommandBufferStatusCompleted)
                        throw std::runtime_error(command.error.localizedDescription.UTF8String);
                    [stages[plan.size() - 1] getBytes:bytes.data() bytesPerRow:header.width * 4
                        fromRegion:MTLRegionMake2D(0, 0, header.width, header.height) mipmapLevel:0];
                    writeExact(bytes.data(), bytes.size());
                }
            }
            return 0;
        } catch (const std::exception& error) {
            std::cerr << error.what() << '\n';
            return 1;
        }
    }
}
