#pragma once
#include <cmath>

namespace multipass {
struct Mesh {
    GLuint vao = 0;
    GLsizei count = 0;
    GLuint depth = 0;
    bool opaque = false;

    bool prepare(NSDictionary *entry, GLuint quad, size_t& storage, size_t limit) {
        if (![entry isKindOfClass:[NSDictionary class]] ||
            ![entry[@"vertices"] isKindOfClass:[NSNumber class]] ||
            ![entry[@"indices"] isKindOfClass:[NSNumber class]]) return false;
        int vertices = [entry[@"vertices"] intValue];
        count = [entry[@"indices"] intValue];
        if (vertices < 3 || vertices > 65536 || count < 3 || count > 1048576 || count%3) return false;
        constexpr size_t stride = sizeof(float)*4;
        storage += size_t(vertices)*stride + size_t(count)*sizeof(uint16_t);
        if (storage > limit) return false;
        std::vector<float> points(vertices*4);
        std::vector<uint16_t> indices(count);
        if (!readBytes(points.data(), points.size()*sizeof(float)) ||
            !readBytes(indices.data(), indices.size()*sizeof(uint16_t))) return false;
        for (float value : points) if (!std::isfinite(value)) return false;
        for (auto index : indices) if (index >= vertices) return false;
        GLuint buffers[2];
        glGenVertexArrays(1, &vao);
        glBindVertexArray(vao);
        glGenBuffers(2, buffers);
        glBindBuffer(GL_ARRAY_BUFFER, buffers[0]);
        glBufferData(GL_ARRAY_BUFFER, points.size()*sizeof(float), points.data(), GL_STATIC_DRAW);
        for (GLuint j=0; j<2; ++j) {
            glEnableVertexAttribArray(j);
            glVertexAttribPointer(j, 2, GL_FLOAT, GL_FALSE, stride, reinterpret_cast<const void*>(j*2*sizeof(float)));
        }
        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, buffers[1]);
        glBufferData(GL_ELEMENT_ARRAY_BUFFER, indices.size()*sizeof(uint16_t), indices.data(), GL_STATIC_DRAW);
        glBindVertexArray(quad);
        glBindBuffer(GL_ARRAY_BUFFER, 0);
        return glGetError() == GL_NO_ERROR;
    }

    bool attachDepth(NSString *clear, GLuint framebuffer, int w, int h,
                     size_t& storage, size_t limit) {
        if (!clear) return true;
        if (![clear isKindOfClass:[NSString class]] || !vao ||
            !([clear isEqual:@"black"] || [clear isEqual:@"transparent"])) return false;
        opaque = [clear isEqual:@"black"];
        storage += size_t(w)*h*sizeof(float);
        if (storage > limit) return false;
        glGenRenderbuffers(1, &depth);
        if (!depth) return false;
        glBindRenderbuffer(GL_RENDERBUFFER, depth);
        glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH_COMPONENT32F, w, h);
        glBindRenderbuffer(GL_RENDERBUFFER, 0);
        glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
        glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, depth);
        const bool valid = glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE;
        glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, 0);
        return valid && glGetError() == GL_NO_ERROR;
    }

    void render(GLuint quad, GLuint framebuffer, GLuint input, int width, int height) const {
        glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
        glBindTexture(GL_TEXTURE_2D, input);
        glViewport(0, 0, width, height);
        // A deformed surface can uncover fragments from the previous frame.
        if (depth) {
            // The framebuffer is pooled. Its next user may be a flat, resizable pass.
            glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, depth);
            const GLfloat background[] = {0, 0, 0, opaque ? 1.f : 0.f};
            glClearBufferfv(GL_COLOR, 0, background);
            glClear(GL_DEPTH_BUFFER_BIT);
            glEnable(GL_DEPTH_TEST);
            glDepthFunc(GL_LEQUAL);
            glEnable(GL_BLEND);
            glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
        } else {
            glClear(GL_COLOR_BUFFER_BIT);
        }
        if (vao) {
            glBindVertexArray(vao);
            glDrawElements(GL_TRIANGLES, count, GL_UNSIGNED_SHORT, nullptr);
            glBindVertexArray(quad);
            if (depth) {
                glDisable(GL_DEPTH_TEST);
                glDisable(GL_BLEND);
                glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, 0);
            }
        } else {
            glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
        }
    }
};
}
