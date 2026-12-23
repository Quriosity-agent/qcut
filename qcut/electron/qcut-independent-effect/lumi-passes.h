#pragma once

namespace multipass {

struct Stream {
    GLuint image;
    int width, height;
    bool ready = false;
    std::vector<uint8_t> pixels;

    bool update() {
        uint8_t changed = 0;
        if (!readBytes(&changed, 1) || changed > 1) return false;
        if (!changed) return ready;
        if (!readBytes(pixels.data(), pixels.size())) return false;
        glBindTexture(GL_TEXTURE_2D, image);
        glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data());
        ready = true;
        return true;
    }
};

struct Stage {
    GLuint program = 0;
    GLuint framebuffer = 0;
    GLuint output = 0;
    GLint clock = -1, extra = -1;
    int width = 0;
    int height = 0;
    std::vector<GLuint> inputs;
};

static int run(NSDictionary *config, int width, int height) {
    NSArray *textures = config[@"textures"], *passes = config[@"passes"];
    if (![textures isKindOfClass:[NSArray class]] || textures.count > 6 ||
        ![passes isKindOfClass:[NSArray class]] || !passes.count || passes.count > 8) return 15;
    const bool extended = [config[@"extendedClock"] boolValue];
    GLuint vao;
    glGenVertexArrays(1, &vao);
    glBindVertexArray(vao);
    glDisable(GL_DITHER);
    std::vector<GLuint> images;
    std::vector<Stream> streams;
    std::vector<Stage> stages;
    const GLuint original = texture(width, height);
    for (NSDictionary *item in textures) {
        if (![item isKindOfClass:[NSDictionary class]]) return 15;
        int w = [item[@"width"] intValue], h = [item[@"height"] intValue];
        if (w < 1 || h < 1 || w > 4096 || h > 4096) return 15;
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
        if (![pass isKindOfClass:[NSDictionary class]] ||
            ![pass[@"source"] isKindOfClass:[NSString class]] ||
            ![pass[@"inputs"] isKindOfClass:[NSDictionary class]]) return 15;
        Stage stage;
        stage.width = pass[@"width"] ? [pass[@"width"] intValue] : width;
        stage.height = pass[@"height"] ? [pass[@"height"] intValue] : height;
        if (stage.width < 1 || stage.height < 1 || stage.width > 16384 || stage.height > 16384 ||
            size_t(stage.width) * stage.height > size_t(4096) * 4096) return 15;
        stage.program = loadProgram(pass[@"source"]);
        if (!stage.program) return 3;
        setUniforms(stage.program, pass[@"uniforms"]);
        stage.clock = glGetUniformLocation(stage.program, "qClock");
        if (extended) stage.extra = glGetUniformLocation(stage.program, "qExtra");
        NSDictionary *inputs = pass[@"inputs"];
        if (inputs.count > 8) return 15;
        for (NSString *name in inputs) {
            // Zero is the source frame. Positive indices reference earlier passes, negative indices package textures.
            if (![inputs[name] isKindOfClass:[NSNumber class]]) return 15;
            int index = [inputs[name] intValue];
            if (index > int(stages.size()) || index < -int(images.size())) return 15;
            GLuint binding = index > 0 ? stages[index-1].output : index < 0 ? images[-index-1] : original;
            glUniform1i(glGetUniformLocation(stage.program, name.UTF8String), GLint(stage.inputs.size()));
            stage.inputs.push_back(binding);
        }
        stage.output = texture(stage.width, stage.height);
        stage.framebuffer = target(stage.output);
        if (!stage.framebuffer) return 4;
        stages.push_back(stage);
    }
    if (stages.back().width != width || stages.back().height != height) return 15;
    std::vector<uint8_t> rgba(size_t(width) * height * 4);
    std::array<float,8> clock;
    while (readBytes(clock.data(), (extended ? 8 : 4) * sizeof(float))) {
        glActiveTexture(GL_TEXTURE0);
        for (auto& stream : streams) if (!stream.update()) return 5;
        if (!readBytes(rgba.data(),rgba.size())) return 5;
        flipRows(rgba, 4*width, height);
        glBindTexture(GL_TEXTURE_2D, original);
        glTexSubImage2D(GL_TEXTURE_2D,0,0,0,width,height,GL_RGBA,GL_UNSIGNED_BYTE,rgba.data());
        for (const Stage& stage : stages) {
            glUseProgram(stage.program);
            glUniform4fv(stage.clock,1,clock.data());
            if (extended) glUniform4fv(stage.extra,1,clock.data()+4);
            for (size_t i=1;i<stage.inputs.size();i++) {
                glActiveTexture(GL_TEXTURE0 + i);
                glBindTexture(GL_TEXTURE_2D, stage.inputs[i]);
            }
            glActiveTexture(GL_TEXTURE0);
            draw(stage.program,stage.framebuffer,stage.inputs.empty()?original:stage.inputs[0],
                 stage.width,stage.height,false,true);
        }
        glReadPixels(0,0,width,height,GL_RGBA,GL_UNSIGNED_BYTE,rgba.data());
        if (glGetError()!=GL_NO_ERROR) return 6;
        flipRows(rgba, 4*width, height);
        if (fwrite(rgba.data(),1,rgba.size(),stdout)!=rgba.size() || fflush(stdout)) return 7;
    }
    return 0;
}

}
