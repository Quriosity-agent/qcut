#pragma once

struct ScreenPasses {
    GLuint blur = 0;
    GLuint targets[2] = {};
    GLuint images[2] = {};
    int unit = 0;
    float radius = 0;
    bool diagonal = false;

    bool prepare(GLuint program, NSDictionary *options, int width, int height) {
        NSArray *textures = options[@"textures"];
        if (textures && (![textures isKindOfClass:[NSArray class]] || textures.count > 6)) return false;
        glUseProgram(program);
        for (NSDictionary *item in textures) {
            if (![item isKindOfClass:[NSDictionary class]] ||
                ![item[@"name"] isKindOfClass:[NSString class]]) return false;
            int w = [item[@"width"] intValue], h = [item[@"height"] intValue];
            if (w < 1 || h < 1 || w > 4096 || h > 4096) return false;
            std::vector<uint8_t> pixels(size_t(w) * h * 4);
            if (!readBytes(pixels.data(), pixels.size())) return false;
            // Pinned mask UVs address PNG rows in file order.
            glActiveTexture(GL_TEXTURE0 + ++unit);
            texture(w, h);
            glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, w, h, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data());
            glUniform1i(glGetUniformLocation(program, [item[@"name"] UTF8String]), unit);
        }
        glActiveTexture(GL_TEXTURE0);
        radius = [options[@"radius"] floatValue];
        if (!radius) return true;
        if (radius < 0 || radius > 2 || ![options[@"kernelVertex"] isKindOfClass:[NSString class]] ||
            ![options[@"kernel"] isKindOfClass:[NSString class]]) return false;
        glUniform1i(glGetUniformLocation(program, "outsideImageTexture"), ++unit);
        blur = loadProgram(options[@"kernel"], [options[@"kernelVertex"] UTF8String]);
        if (!blur) return false;
        diagonal = [options[@"diagonal"] boolValue];
        bool referenceSize = [options[@"referenceSize"] boolValue];
        glUniform2f(glGetUniformLocation(blur, "inputSize"), referenceSize ? 720 : width, referenceSize ? 1280 : height);
        for (int i = 0; i < 2; ++i) {
            images[i] = texture(width, height);
            targets[i] = target(images[i]);
            if (!targets[i]) return false;
        }
        return true;
    }

    void process(GLuint input, int width, int height) {
        if (!blur) return;
        glUseProgram(blur);
        GLint scale = glGetUniformLocation(blur, "u_scale");
        glUniform2f(scale, radius, diagonal ? radius : 0);
        draw(blur, targets[0], input, width, height);
        glUniform2f(scale, diagonal ? radius : 0, radius);
        draw(blur, targets[1], images[0], width, height);
        glActiveTexture(GL_TEXTURE0 + unit);
        glBindTexture(GL_TEXTURE_2D, images[1]);
        glActiveTexture(GL_TEXTURE0);
    }
};
