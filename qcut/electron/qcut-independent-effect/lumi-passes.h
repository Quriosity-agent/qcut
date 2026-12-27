#pragma once
#include "lumi-pixel-transfer.h"
#include "lumi-video.h"
#include "lumi-mesh.h"
#include "lumi-vector-tracks.h"

namespace multipass {

struct Stream {
    GLuint image;
    int width, height;
    bool ready = false;
    std::vector<uint8_t> pixels;
    VideoSurface video{};

    bool update() {
        uint8_t changed = 0;
        if (!readBytes(&changed, 1) || changed > 1) return false;
        if (!changed) return ready;
        if (!readBytes(pixels.data(), pixels.size())) return false;
        if (video.program) video.update(pixels.data());
        else {
            glBindTexture(GL_TEXTURE_2D, image);
            glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data());
        }
        ready = true;
        return true;
    }
};

struct HistoryInput {
    size_t unit, cache;
    int age;
};

struct Stage {
    Mesh mesh;
    VectorTracks tracks;
    bool custom = false;
    bool sourceAlpha = false;
    bool immutable = false;
    bool rendered = false;
    GLuint program = 0;
    GLuint framebuffer = 0;
    GLuint output = 0;
    GLint clocks[4] = {-1, -1, -1, -1};
    int slot = 0;
    int enabledSlot = -1;
    bool externalRead = false;
    int width = 0;
    int height = 0;
    int frameWidth = 0;
    int frameHeight = 0;
    bool clockSize = false;
    std::vector<GLuint> inputs;
    std::array<bool,16> cubes{};
    std::vector<HistoryInput> reads;
    std::vector<std::pair<size_t, size_t>> routes;

    bool resize(const float *values) {
        if (!clockSize) return true;
        // The backing texture may shrink, but its maximum allocation is charged up front.
        const float w = values[6], h = values[7];
        if (!(w >= 1 && w <= width && h >= 1 && h <= height) ||
            w != int(w) || h != int(h)) return false;
        if (frameWidth == int(w) && frameHeight == int(h)) return true;
        frameWidth = int(w);
        frameHeight = int(h);
        glBindTexture(GL_TEXTURE_2D, output);
        glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, frameWidth, frameHeight, 0,
                     GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
        glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
        return glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE &&
               glGetError() == GL_NO_ERROR;
    }
};
}

#include "lumi-history.h"

namespace multipass {

// Logical pass numbers are one-based. While a pass is drawing its inputs
// must remain distinct from its target, including the last read of each.
class TargetPool {
    struct Slot {
        int width, height;
        GLuint output, framebuffer;
        size_t lastRead;
    };
    std::vector<size_t> lastRead;
    std::vector<Slot> slots;

public:
    bool plan(NSArray *passes, NSArray *cache) {
        lastRead.resize(passes.count + 1);
        size_t cursor = 0;
        for (NSDictionary *pass in passes) {
            if (![pass isKindOfClass:[NSDictionary class]] ||
                ![pass[@"inputs"] isKindOfClass:[NSDictionary class]]) return false;
            NSDictionary *inputs = pass[@"inputs"];
            if (inputs.count > 16) return false;
            for (NSNumber *source in inputs.allValues) {
                if (![source isKindOfClass:[NSNumber class]]) return false;
                int index = source.intValue;
                if (index > int(cursor)) return false;
                if (index > 0) lastRead[index] = cursor + 1;
            }
            ++cursor;
        }
        for (NSDictionary *entry in cache) {
            if (![entry isKindOfClass:[NSDictionary class]]) return false;
            NSNumber *source = entry[@"source"];
            if (source && ![source isKindOfClass:[NSNumber class]]) return false;
            int index = source.intValue;
            if (index < 0 || index > int(cursor)) return false;
            if (index) lastRead[index] = cursor + 1;
        }
        return true;
    }

    bool prepare(Stage& stage, size_t index, bool fullWrite, size_t& storage, size_t limit) {
        // A history source can be read on the next frame, before an indexed
        // capture. Variable-size targets also retain their own resize state.
        const bool shared = fullWrite && !stage.clockSize && lastRead[index] < lastRead.size();
        if (shared) {
            for (auto& slot : slots) {
                if (slot.lastRead >= index || slot.width != stage.width || slot.height != stage.height) continue;
                stage.output = slot.output;
                stage.framebuffer = slot.framebuffer;
                slot.lastRead = lastRead[index];
                return true;
            }
        }
        storage += size_t(stage.width)*stage.height*4;
        if (storage > limit) return false;
        stage.output = texture(stage.width, stage.height);
        stage.framebuffer = target(stage.output);
        if (shared) slots.push_back({stage.width,stage.height,stage.output,stage.framebuffer,lastRead[index]});
        return true;
    }
};

static int run(NSDictionary *config, int width, int height) {
    constexpr int maxPasses = 72;
    NSArray *textures = config[@"textures"], *passes = config[@"passes"];
    if (![textures isKindOfClass:[NSArray class]] || textures.count > 16 ||
        ![passes isKindOfClass:[NSArray class]] || !passes.count || passes.count > maxPasses) return 15;
    const int vectors = config[@"clockVectors"] ? [config[@"clockVectors"] intValue]
        : ([config[@"extendedClock"] boolValue] ? 2 : 1);
    if (vectors < 1 || vectors > 4) return 15;
    constexpr const char *clockNames[] = {"qClock", "qExtra", "qDetail", "qControl"};
    const int slots = config[@"clockSlots"] ? [config[@"clockSlots"] intValue] : 1;
    if (slots < 1 || slots > maxPasses) return 15;
    const int stride = vectors * 4;
    size_t parameterCount = slots * stride;
    size_t storage = size_t(width)*height*4;
    constexpr size_t maxStorage = 512u*1024*1024;
    NSArray *cache = config[@"history"];
    if (cache && (![cache isKindOfClass:[NSArray class]] || cache.count > 8)) return 15;
    std::vector<History> history(cache.count);
    TargetPool pool;
    if (!pool.plan(passes,cache)) return 15;
    GLuint vao;
    glGenVertexArrays(1, &vao);
    glBindVertexArray(vao);
    glDisable(GL_DITHER);
    std::vector<GLuint> images;
    std::array<bool,16> cubeImages{};
    std::vector<Stream> streams;
    std::vector<Stage> stages;
    const int routed = [config[@"routedInputs"] intValue];
    if (routed < 0 || routed > 10 || routed > int(textures.count)) return 15;
    std::vector<uint8_t> routing(routed);
    GLuint conversion = 0;
    const GLuint original = texture(width, height);
    for (NSDictionary *item in textures) {
        if (![item isKindOfClass:[NSDictionary class]]) return 15;
        int w = [item[@"width"] intValue], h = [item[@"height"] intValue];
        if (w < 1 || h < 1 || w > 4096 || h > 4096) return 15;
        if (images.size() < routing.size() && (w != width || h != height ||
            ![item[@"stream"] boolValue] || [item[@"yuv420p"] boolValue])) return 15;
        if ([item[@"rgbCube"] boolValue]) {
            if (w != h || w < 2 || w > 128 || [item[@"stream"] boolValue] ||
                [item[@"yuv420p"] boolValue] || [item[@"packed"] boolValue]) return 15;
            const size_t texels = size_t(w)*w*w;
            storage += texels*8;
            if (storage > maxStorage) return 15;
            std::vector<float> rgb(texels*3);
            if (!readBytes(rgb.data(), rgb.size()*sizeof(float))) return 5;
            GLuint cube = 0;
            glGenTextures(1, &cube);
            glBindTexture(GL_TEXTURE_3D, cube);
            glTexParameteri(GL_TEXTURE_3D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
            glTexParameteri(GL_TEXTURE_3D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
            for (GLenum axis : {GL_TEXTURE_WRAP_S, GL_TEXTURE_WRAP_T, GL_TEXTURE_WRAP_R})
                glTexParameteri(GL_TEXTURE_3D, axis, GL_CLAMP_TO_EDGE);
            glTexImage3D(GL_TEXTURE_3D, 0, GL_RGBA16F, w,w,w, 0, GL_RGB, GL_FLOAT, rgb.data());
            if (glGetError() != GL_NO_ERROR) return 15;
            cubeImages[images.size()] = true;
            images.push_back(cube);
            continue;
        }
        storage += size_t(w)*h*4;
        if ([item[@"yuv420p"] boolValue]) storage += size_t(VideoSurface::pitch(w) + VideoSurface::pitch(w/2))*h;
        if (storage > maxStorage) return 15;
        if ([item[@"yuv420p"] boolValue]) {
            if (![item[@"stream"] boolValue] || w%2 || h%2) return 15;
            if (!conversion) conversion = VideoSurface::convertProgram();
            const bool packed = [item[@"packed"] boolValue];
            images.push_back(texture(packed ? w/2 : w, h));
            Stream clip{images.back(),w,h,false,std::vector<uint8_t>(size_t(w)*h*3/2)};
            if (!clip.video.prepare(conversion,clip.image,w,h,packed)) return 15;
            streams.push_back(std::move(clip));
            continue;
        }
        images.push_back(texture(w, h));
        if ([item[@"stream"] boolValue]) {
            streams.push_back({images.back(), w, h, false, std::vector<uint8_t>(size_t(w) * h * 4)});
            continue;
        }
        std::vector<uint8_t> pixels(size_t(w) * h * 4);
        if (!readBytes(pixels.data(), pixels.size())) return 5;
        glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, w, h, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data());
    }
    for (NSDictionary *pass in passes) {
        NSString *source = pass[@"source"];
        NSNumber *shared = pass[@"fragmentFrom"];
        if (shared) {
            if (source || ![shared isKindOfClass:[NSNumber class]] ||
                CFGetTypeID((__bridge CFTypeRef)shared) == CFBooleanGetTypeID()) return 15;
            const double index = shared.doubleValue;
            if (!(index >= 0 && index < stages.size()) || index != int(index)) return 15;
            source = passes[int(index)][@"source"];
        }
        if (![source isKindOfClass:[NSString class]] || !source.length) return 15;
        Stage stage;
        NSNumber *enabledSlot = pass[@"enabledSlot"];
        if (enabledSlot) {
            if (![enabledSlot isKindOfClass:[NSNumber class]]) return 15;
            const double index = enabledSlot.doubleValue;
            if (!(index >= 0 && index < slots) || index != int(index)) return 15;
            stage.enabledSlot = int(index);
        }
        stage.width = pass[@"width"] ? [pass[@"width"] intValue] : width;
        stage.height = pass[@"height"] ? [pass[@"height"] intValue] : height;
        if (stage.width < 1 || stage.height < 1 || stage.width > 16384 || stage.height > 16384 ||
            size_t(stage.width) * stage.height > size_t(4096) * 4096) return 15;
        if (pass[@"clockSize"] && ![pass[@"clockSize"] isKindOfClass:[NSNumber class]]) return 15;
        stage.clockSize = [pass[@"clockSize"] boolValue];
        if (stage.clockSize && stride < 8) return 15;
        stage.frameWidth = stage.width;
        stage.frameHeight = stage.height;
        stage.slot = [pass[@"clockSlot"] intValue];
        if (stage.slot < 0 || stage.slot >= slots) return 15;
        NSString *vertex = pass[@"vertex"];
        if (vertex && (![vertex isKindOfClass:[NSString class]] || !vertex.length)) return 15;
        stage.custom = vertex != nil;
        if (pass[@"sourceAlpha"] && ![pass[@"sourceAlpha"] isKindOfClass:[NSNumber class]]) return 15;
        stage.sourceAlpha = [pass[@"sourceAlpha"] boolValue];
        if (pass[@"mesh"] && (!stage.custom ||
            !stage.mesh.prepare(pass[@"mesh"],vao,storage,maxStorage))) return 15;
        if (stage.mesh.depthWriteIndices && ![pass[@"depthClear"] isEqual:@"transparent-replace"]) return 15;
        if (id points = pass[@"pointCount"]) {
            if (!stage.custom || stage.sourceAlpha || stage.clockSize || pass[@"mesh"] ||
                pass[@"depthClear"] || ![points isKindOfClass:[NSNumber class]]) return 15;
            const int n = [points intValue];
            if (n < 1 || n > stage.width * stage.height || [points doubleValue] != n) return 15;
            stage.mesh.pointCount = n;
            glGenVertexArrays(1, &stage.mesh.vao);
            if (!stage.mesh.vao) return 15;
        }
        stage.program = loadProgram(source,vertex.UTF8String);
        if (!stage.program) return 3;
        setUniforms(stage.program, pass[@"uniforms"]);
        if (!stage.tracks.prepare(stage.program, pass[@"vectorTracks"], parameterCount)) return 15;
        for (int v = 0; v < vectors; ++v)
            stage.clocks[v] = glGetUniformLocation(stage.program, clockNames[v]);
        NSDictionary *inputs = pass[@"inputs"];
        NSDictionary *reads = pass[@"history"];
        if (reads && ![reads isKindOfClass:[NSDictionary class]]) return 15;
        if (inputs.count + reads.count > 16) return 15;
        for (NSString *name in inputs) {
            // Zero is the source frame. Positive indices reference earlier passes, negative indices package textures.
            int index = [inputs[name] intValue];
            if (index < -int(images.size())) return 15;
            if (index > 0 && stages[index-1].enabledSlot != stage.enabledSlot)
                stages[index-1].externalRead = true;
            GLuint binding = index > 0 ? stages[index-1].output : index < 0 ? images[-index-1] : original;
            glUniform1i(glGetUniformLocation(stage.program, name.UTF8String), GLint(stage.inputs.size()));
            if (index < 0 && index >= -routed)
                stage.routes.emplace_back(stage.inputs.size(), size_t(-index-1));
            if (index < 0) stage.cubes[stage.inputs.size()] = cubeImages[-index-1];
            stage.inputs.push_back(binding);
        }
        for (NSString *name in reads) {
            NSDictionary *binding = reads[name];
            if (![binding isKindOfClass:[NSDictionary class]] || inputs[name]) return 15;
            int slot = [binding[@"cache"] intValue], age = [binding[@"age"] intValue];
            if (slot < 0 || slot >= int(cache.count) || age < 1) return 15;
            glUniform1i(glGetUniformLocation(stage.program,name.UTF8String), GLint(stage.inputs.size()));
            stage.reads.push_back({stage.inputs.size(),size_t(slot),age});
            stage.inputs.push_back(original);
        }
        const bool writesAll = stage.custom || ![pass[@"source"] containsString:@"discard"];
        if (!pool.prepare(stage,stages.size()+1,writesAll,storage,maxStorage)) return 15;
        if (!stage.framebuffer) return 4;
        if ((pass[@"depthClear"] || stage.mesh.instances) && (stage.clockSize || stage.sourceAlpha ||
            !stage.mesh.attachDepth(pass[@"depthClear"], stage.framebuffer, stage.width,
                                    stage.height, storage, maxStorage))) return 15;
        if (NSNumber *layer = inputs[@"qParticleBase"]) {
            int index = layer.intValue;
            if (!stage.mesh.instances || index < 1 || index > int(stages.size()) || layer.doubleValue != index)
                return 15;
            const auto& base = stages[index-1];
            if (base.clockSize || base.width != stage.width || base.height != stage.height ||
                base.framebuffer == stage.framebuffer) return 15;
            stage.mesh.particleBase = base.framebuffer;
        }
        stages.push_back(stage);
    }
    if (stages.back().clockSize || stages.back().width != width || stages.back().height != height) return 15;
    stages.back().externalRead = true;
    size_t historyBytes = 0;
    for (size_t k=0; k<history.size(); ++k) {
        if (!history[k].prepare(cache[k],original,width,height,stages,historyBytes)) return 15;
        int source = history[k].sourceIndex;
        if (source && stages[source-1].clockSize) return 15;
        if (source) stages[source-1].externalRead = true;
    }
    if (storage+historyBytes > maxStorage) return 15;
    for (size_t k=0; k<stages.size(); ++k) {
        for (const auto& read : stages[k].reads) {
            const auto& bank = history[read.cache];
            if (read.age > int(bank.slots.size())) return 15;
            if (bank.indexed && (read.age!=1 || bank.sourceIndex>int(k))) return 15;
        }
    }
    // Only retain unaliased targets sampled exclusively from static package images.
    // The final framebuffer must still be bound on every readback.
    for (auto& stage : stages) {
        if (&stage == &stages.back() || stage.enabledSlot >= 0 || stage.custom || stage.clockSize ||
            stage.inputs.empty() || !stage.reads.empty() || !stage.tracks.bindings.empty()) continue;
        const auto animated = [](GLint location) { return location >= 0; };
        if (std::any_of(stage.clocks, stage.clocks + 4, animated)) continue;
        const auto aliasesTarget = [&](const Stage& other) {
            return &stage != &other && stage.output == other.output;
        };
        if (std::any_of(stages.begin(), stages.end(), aliasesTarget)) continue;
        const auto fixed = [&](GLuint input) {
            if (std::find(images.begin(), images.end(), input) == images.end()) return false;
            return std::none_of(streams.begin(), streams.end(),
                                [&](const Stream& stream) { return stream.image == input; });
        };
        stage.immutable = std::all_of(stage.inputs.begin(), stage.inputs.end(), fixed);
    }
    PixelTransfer pixels(width, height);
    if (!pixels.prepare(maxStorage - storage - historyBytes)) return 6;
    std::vector<float> clock(parameterCount);
    while (readBytes(clock.data(), clock.size()*sizeof(float))) {
        glActiveTexture(GL_TEXTURE0);
        if (!history.empty()) {
            uint8_t change;
            if (!readBytes(&change,1) || change > 2) return 5;
            for (auto& item : history) item.begin(change);
        }
        // Auxiliary images are top-down; the primary framebuffer has a different orientation.
        // Only streams in the verified same-size RGBA prefix can alias one another.
        if (routed) {
            if (!readBytes(routing.data(), routing.size())) return 5;
            bool referenced[10] = {};
            for (const auto index : routing) {
                if (index >= routed) return 5;
                referenced[index] = true;
            }
            for (int index = 0; index < routed; ++index)
                if (referenced[index] && !streams[index].update()) return 5;
        }
        for (size_t index = routing.size(); index < streams.size(); ++index)
            if (!streams[index].update()) return 5;
        if (!pixels.upload(original)) return 5;
        for (Stage& stage : stages) {
            if (stage.immutable && stage.rendered) continue;
            const float *values = clock.data()+stage.slot*stride;
            if (!stage.resize(values)) return 15;
            for (const auto& read : stage.reads) {
                auto& bank = history[read.cache];
                GLuint image = bank.indexed ? bank.selectFrame(values,original)
                                            : bank.sample(read.age,original);
                if (!image) return 15;
                stage.inputs[read.unit] = image;
            }
            if (stage.enabledSlot >= 0 && clock[stage.enabledSlot*stride] == 0) {
                if (!stage.externalRead) continue;
                // A pooled attachment can still contain another layer or an earlier frame.
                constexpr GLfloat clear[4] = {};
                glBindFramebuffer(GL_FRAMEBUFFER, stage.framebuffer);
                glClearBufferfv(GL_COLOR, 0, clear);
                continue;
            }
            for (const auto& [unit, slot] : stage.routes)
                stage.inputs[unit] = streams[routing[slot]].image;
            glUseProgram(stage.program);
            stage.tracks.bind(clock.data());
            for (int v = 0; v < vectors; ++v)
                if (stage.clocks[v] >= 0) glUniform4fv(stage.clocks[v], 1, values + v * 4);
            for (size_t i=1;i<stage.inputs.size();i++) {
                glActiveTexture(GL_TEXTURE0 + i);
                glBindTexture(stage.cubes[i] ? GL_TEXTURE_3D : GL_TEXTURE_2D, stage.inputs[i]);
            }
            glActiveTexture(GL_TEXTURE0);
            GLuint first = stage.inputs.empty() ? original : stage.inputs[0];
            // The quad and mesh draw helpers also bind a 2D texture on unit zero.
            if (stage.cubes[0]) {
                glBindTexture(GL_TEXTURE_3D, first);
                first = 0;
            }
            if (stage.sourceAlpha) {
                glEnable(GL_BLEND);
                glBlendFunc(GL_SRC_ALPHA, GL_ZERO);
            }
            if (stage.custom)
                stage.mesh.render(vao, stage.framebuffer, first, stage.frameWidth, stage.frameHeight);
            else
                draw(stage.program,stage.framebuffer,first,stage.frameWidth,stage.frameHeight,false,true);
            if (stage.sourceAlpha) glDisable(GL_BLEND);
            stage.rendered = true;
        }
        if (!pixels.download()) return 7;
    }
    return 0;
}

}
