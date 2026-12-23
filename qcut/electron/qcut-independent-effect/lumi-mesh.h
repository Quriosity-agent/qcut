#pragma once
#include <cmath>

namespace multipass {
struct Mesh {
    GLuint vao = 0;
    GLsizei count = 0;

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

    void render(GLuint quad, GLuint framebuffer, GLuint input, int width, int height) const {
        glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
        glBindTexture(GL_TEXTURE_2D, input);
        glViewport(0, 0, width, height);
        // A deformed surface can uncover fragments from the previous frame.
        glClear(GL_COLOR_BUFFER_BIT);
        if (vao) {
            glBindVertexArray(vao);
            glDrawElements(GL_TRIANGLES, count, GL_UNSIGNED_SHORT, nullptr);
            glBindVertexArray(quad);
        } else {
            glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
        }
    }
};
}
