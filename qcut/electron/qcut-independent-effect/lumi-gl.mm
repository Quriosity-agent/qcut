#define GL_SILENCE_DEPRECATION
#import <Foundation/Foundation.h>
#include <OpenGL/OpenGL.h>
#include <OpenGL/CGLRenderers.h>
#include <OpenGL/gl3.h>
#include <algorithm>
#include <array>
#include <cstdio>
#include <sys/socket.h>
#include <unistd.h>
#include <cstring>
#include <vector>

static bool readBytes(void *destination, size_t size) {
    return fread(destination, 1, size, stdin) == size;
}

static GLuint compile(GLenum kind, const char *source) {
    GLuint shader = glCreateShader(kind);
    glShaderSource(shader, 1, &source, nullptr);
    glCompileShader(shader);
    GLint ok = 0;
    glGetShaderiv(shader, GL_COMPILE_STATUS, &ok);
    if (!ok) {
        char message[768] = {};
        glGetShaderInfoLog(shader, sizeof(message), nullptr, message);
        fprintf(stderr, "Shader compilation failed: %s\n", message);
        return 0;
    }
    return shader;
}

static GLuint loadProgram(NSString *source, const char *customVertex = nullptr) {
    const char *vertex = R"(#version 410 core
layout(location=0) in vec2 column;
uniform bool projection;
uniform bool screenQuad;
uniform bool topDown;
out vec2 vUv;
void main() {
    if (!projection) {
        // The quad diagonal changes UV interpolation at scanline and noise boundaries.
        vUv = screenQuad ? vec2(1 - (gl_VertexID & 1), gl_VertexID >> 1)
                         : vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        gl_Position = vec4(2.0 * vUv - 1.0, 0.0, 1.0);
        if (topDown) gl_Position.y = -gl_Position.y;
        return;
    }
    // The strip diagonal and the measured 53.1-degree projection both affect noise seeds.
    float y = float(gl_VertexID & 1);
    vUv = vec2(column.y, y);
    gl_Position = vec4(vec2(column.x, (y - 0.5) * 10.) * 2.0013144, 0., 10.);
})";
    GLuint vs = compile(GL_VERTEX_SHADER, customVertex ? customVertex : vertex);
    GLuint fs = compile(GL_FRAGMENT_SHADER, source.UTF8String);
    if (!vs || !fs) return 0;
    GLuint program = glCreateProgram();
    glAttachShader(program, vs);
    glAttachShader(program, fs);
    glLinkProgram(program);
    glDeleteShader(vs);
    glDeleteShader(fs);
    GLint ok = 0;
    glGetProgramiv(program, GL_LINK_STATUS, &ok);
    if (!ok) return 0;
    glUseProgram(program);
    return program;
}

static void setUniforms(GLuint program, NSDictionary *values) {
    GLint count = 0;
    glGetProgramiv(program, GL_ACTIVE_UNIFORMS, &count);
    for (int i = 0; i < count; i++) {
        char name[256] = {};
        GLint size;
        GLenum type;
        glGetActiveUniform(program, i, sizeof(name), nullptr, &size, &type, name);
        GLint slot = glGetUniformLocation(program, name);
        if (type == GL_SAMPLER_2D) {
            glUniform1i(slot, 0);
            continue;
        }
        id value = values[[NSString stringWithUTF8String:name]];
        if (!value) continue;
        NSArray *list = [value isKindOfClass:[NSArray class]] ? value : @[value];
        float v[4] = {};
        for (NSUInteger k=0; k<std::min<NSUInteger>(list.count, 4); k++) {
            v[k] = [list[k] floatValue];
        }
        switch (type) {
            case GL_INT: case GL_BOOL: glUniform1i(slot, (int)v[0]); break;
            case GL_FLOAT: glUniform1f(slot,v[0]); break;
            case GL_FLOAT_VEC2: glUniform2fv(slot,1,v); break;
            case GL_FLOAT_VEC3: glUniform3fv(slot,1,v); break;
            case GL_FLOAT_VEC4: glUniform4fv(slot,1,v); break;
        }
    }
}

static void flipRows(std::vector<uint8_t>& bytes, int stride, int height) {
    for (int y = 0; y < height / 2; y++) {
        auto first = bytes.begin() + y * stride;
        std::swap_ranges(first, first + stride, bytes.begin() + (height - y - 1) * stride);
    }
}

static GLuint texture(int w, int h) {
    GLuint id;
    glGenTextures(1, &id);
    glBindTexture(GL_TEXTURE_2D, id);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, w, h, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
    return id;
}

static GLuint target(GLuint image) {
    GLuint id;
    glGenFramebuffers(1, &id);
    glBindFramebuffer(GL_FRAMEBUFFER, id);
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, image, 0);
    return glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE ? id : 0;
}

static void draw(GLuint program, GLuint framebuffer, GLuint image, int w, int h, bool projected = false, bool quad = false) {
    glUseProgram(program);
    glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
    glBindTexture(GL_TEXTURE_2D, image);
    glViewport(0, 0, w, h);
    glUniform1i(glGetUniformLocation(program, "projection"), projected);
    glUniform1i(glGetUniformLocation(program, "screenQuad"), quad);
    glDrawArrays(projected || quad ? GL_TRIANGLE_STRIP : GL_TRIANGLES, 0, projected ? 202 : quad ? 4 : 3);
}

static bool opaque(const std::vector<uint8_t>& rgba) {
    for (size_t i = 3; i < rgba.size(); i += 4) {
        if (rgba[i] != 255) return false;
    }
    return true;
}

#include "lumi-screen.h"
#include "lumi-passes.h"

static int run(NSDictionary *options) {
    int w = [options[@"width"] intValue], h = [options[@"height"] intValue];
    if (w < 1 || h < 1 || w > 16384 || h > 16384 || w * h > 4096 * 4096) return 2;
    if (options[@"passes"]) return multipass::run(options, w, h);
    NSString *vertex = options[@"vertex"];
    if (vertex && ![vertex isKindOfClass:[NSString class]]) return 3;
    GLuint program = loadProgram(options[@"source"], vertex.UTF8String);
    if (!program) return 3;
    setUniforms(program, options[@"uniforms"]);
    GLint progress = glGetUniformLocation(program, "progress");
    GLint intensity = glGetUniformLocation(program, "intensity");
    const bool hasExtra = [options[@"extraClock"] boolValue];
    GLint extra = hasExtra ? glGetUniformLocation(program, "extraClock") : -1;
    if (hasExtra && extra < 0) return 3;
    GLuint vao;
    glGenVertexArrays(1, &vao);
    glBindVertexArray(vao);
    // Upload the 100-column plane as floats. GPU division by 100 can round differently.
    std::array<std::array<float, 2>, 202> grid;
    for (int i = 0; i <= 100; ++i) {
        grid[i * 2] = grid[i * 2 + 1] = {(i - 50) / 10.f, i / 100.f};
    }
    GLuint buffer;
    glGenBuffers(1, &buffer);
    glBindBuffer(GL_ARRAY_BUFFER, buffer);
    glBufferData(GL_ARRAY_BUFFER, sizeof(grid), grid.data(), GL_STATIC_DRAW);
    glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 0, nullptr);
    glEnableVertexAttribArray(0);
    // The authored screen pass samples a square intermediate even for portrait media.
    constexpr int side = 1024;
    bool direct = [options[@"direct"] boolValue];
    GLuint input = texture(w, h), square = direct ? 0 : texture(side, side);
    GLuint effectTarget = direct ? 0 : target(square), outputTarget = target(texture(w, h));
    if ((!direct && !effectTarget) || !outputTarget) return 4;
    GLuint copy = direct ? 0 : loadProgram(@"#version 410 core\nin vec2 vUv;uniform sampler2D src;uniform bool opaqueInput;out vec4 pixel;void main(){pixel=texture(src,vUv);if(opaqueInput)pixel.a=1.0;}");
    if (!direct && !copy) return 3;
    GLint opaqueInput = direct ? -1 : glGetUniformLocation(copy, "opaqueInput");

    bool projected = [options[@"projected"] boolValue];
    bool quad = [options[@"screenQuad"] boolValue];
    bool topDown = direct && [options[@"topDown"] boolValue];
    glUseProgram(program);
    glUniform1i(glGetUniformLocation(program, "topDown"), topDown);
    ScreenPasses background;
    if (!background.prepare(program, options, w, h)) return 14;
    glDisable(GL_DITHER);
    std::vector<uint8_t> rgba(size_t(w) * h * 4);
    std::array<float, 3> clock;
    while (readBytes(clock.data(), (hasExtra ? 3 : 2) * sizeof(float))) {
        if (!readBytes(rgba.data(), rgba.size())) return 5;
        flipRows(rgba, 4*w, h);
        glBindTexture(GL_TEXTURE_2D, input);
        glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, w, h, GL_RGBA, GL_UNSIGNED_BYTE, rgba.data());
        background.process(input, clock[0]);
        glUseProgram(program);
        glUniform1f(progress, clock[0]);
        glUniform1f(intensity, clock[1]);
        if (hasExtra) glUniform1f(extra, clock[2]);
        if (direct) {
            draw(program, outputTarget, input, w, h, false, quad);
        } else {
            draw(program, effectTarget, input, side, side, projected);
            // The screen pass resolves out-of-bounds zero samples over opaque black.
            glUseProgram(copy);
            glUniform1i(opaqueInput, opaque(rgba));
            draw(copy, outputTarget, square, w, h);
        }
        glReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,rgba.data());
        if (glGetError()!=GL_NO_ERROR) return 6;
        if (!topDown) flipRows(rgba, 4*w, h);
        if (fwrite(rgba.data(),1,rgba.size(),stdout)!=rgba.size() || fflush(stdout)) return 7;
    }
    return feof(stdin) ? 0 : 8;
}

#include "camera-renderer.h"

static CGLError activateContext(const CGLPixelFormatAttribute *attributes, CGLContextObj &context) {
    CGLPixelFormatObj format = nullptr;
    GLint count = 0;
    CGLError error = CGLChoosePixelFormat(attributes, &format, &count);
    if (!error && (!format || count == 0)) error = kCGLBadPixelFormat;
    if (!error) error = CGLCreateContext(format, nullptr, &context);
    if (format) CGLReleasePixelFormat(format);
    if (!error && !context) error = kCGLBadContext;
    if (!error) error = CGLSetCurrentContext(context);
    if (error && context) {
        CGLReleaseContext(context);
        context = nullptr;
    }
    return error;
}

static const char *startRenderer(CGLContextObj &context) {
    const CGLPixelFormatAttribute core = (CGLPixelFormatAttribute)kCGLOGLPVersion_GL4_Core;
    const CGLPixelFormatAttribute end = (CGLPixelFormatAttribute)0;
    const CGLPixelFormatAttribute hardware[] = {kCGLPFAOpenGLProfile, core,
        kCGLPFAAccelerated, kCGLPFAAllowOfflineRenderers, end};
    CGLError gpu = activateContext(hardware, context);
    if (!gpu) return "accelerated";

    // Headless macOS guests can run the same GLSL 4.10 passes on Apple's software renderer.
    const CGLPixelFormatAttribute software[] = {kCGLPFAOpenGLProfile, core,
        kCGLPFARendererID, (CGLPixelFormatAttribute)kCGLRendererGenericFloatID,
        kCGLPFAAllowOfflineRenderers, end};
    CGLError cpu = activateContext(software, context);
    if (!cpu) return "software";
    fprintf(stderr, "OpenGL 4.1 context unavailable (hardware: %s, software: %s)\n",
            CGLErrorString(gpu), CGLErrorString(cpu));
    return nullptr;
}

static int runWithContext(NSDictionary *config) {
    CGLContextObj context = nullptr;
    const char *renderer = startRenderer(context);
    if (!renderer) return 12;
    int status = 0;
    if (config) status = run(config);
    else puts(renderer);
    CGLSetCurrentContext(nullptr);
    CGLReleaseContext(context);
    return status;
}

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc == 2 && std::strcmp(argv[1], "--renderer") == 0) return runWithContext(nil);
        // Keep the clock reader from buffering rows consumed by readv.
        if (setvbuf(stdin, nullptr, _IONBF, 0)) return 9;
        // Node uses socket pairs on macOS. Ordinary pipes retain their default capacity.
        const int window = 1 << 20;
        setsockopt(STDIN_FILENO, SOL_SOCKET, SO_RCVBUF, &window, sizeof(window));
        setsockopt(STDOUT_FILENO, SOL_SOCKET, SO_SNDBUF, &window, sizeof(window));
        uint32_t length;
        if (!readBytes(&length,sizeof(length)) || !length || length > 131072) return 9;
        NSMutableData *data = [NSMutableData dataWithLength:length];
        if (!readBytes(data.mutableBytes,length)) return 10;
        NSDictionary *config = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if (![config isKindOfClass:[NSDictionary class]]) return 11;
        if (config[@"camera"]) return camera::run(config);
        if (!config[@"passes"] && ![config[@"source"] isKindOfClass:[NSString class]]) return 11;
        return runWithContext(config);
    }
}
