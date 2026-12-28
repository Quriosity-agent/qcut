#pragma once
#include <cmath>

namespace multipass {
struct Mesh {
    GLuint vao = 0;
    GLsizei count = 0;
    GLenum indexType = GL_UNSIGNED_SHORT;
    GLsizei instances = 0;
    GLsizei pointCount = 0;
    GLsizei depthWriteIndices = 0;
    GLuint particleBase = 0;
    GLuint depth = 0;
    GLuint multisample = 0;
    bool opaque = false;
    bool replaceColor = false;
    bool premultiplied = false;
    bool additive = false;
    bool doubleSided = false;

    bool prepare(NSDictionary *entry, GLuint quad, size_t& storage, size_t limit) {
        if (![entry isKindOfClass:[NSDictionary class]] ||
            ![entry[@"vertices"] isKindOfClass:[NSNumber class]] ||
            ![entry[@"indices"] isKindOfClass:[NSNumber class]]) return false;
        int vertices = [entry[@"vertices"] intValue];
        count = [entry[@"indices"] intValue];
        const bool wide = vertices > 65536;
        id indexBytes = entry[@"indexBytes"];
        if (wide) {
            if (![indexBytes isKindOfClass:[NSNumber class]] || [indexBytes doubleValue] != 4 ||
                vertices > 262144) return false;
        } else if (indexBytes) {
            return false;
        }
        if (vertices < 3 || count < 3 || count > 1048576 || count%3 ||
            [entry[@"vertices"] doubleValue] != vertices || [entry[@"indices"] doubleValue] != count) return false;
        if (id n = entry[@"instances"]) {
            if (![n isKindOfClass:[NSNumber class]] || vertices != 4 || count != 6 ||
                !([n doubleValue] >= 1 && [n doubleValue] <= 262144) ||
                [n doubleValue] != [n intValue]) return false;
            instances = [n intValue];
        }
        if (id prefix = entry[@"depthWriteIndices"]) {
            if (instances || ![prefix isKindOfClass:[NSNumber class]]) return false;
            const double length = [prefix doubleValue];
            if (!(length >= 3 && length < count) || length != int(length) || int(length)%3) return false;
            depthWriteIndices = int(length);
        }
        indexType = wide ? GL_UNSIGNED_INT : GL_UNSIGNED_SHORT;
        return wide ? upload<uint32_t>(vertices, quad, storage, limit)
                    : upload<uint16_t>(vertices, quad, storage, limit);
    }

    template <class Index>
    bool upload(int vertices, GLuint quad, size_t& storage, size_t limit) {
        constexpr size_t stride = sizeof(float)*4;
        storage += size_t(vertices)*stride + size_t(count)*sizeof(Index);
        if (storage > limit) return false;
        std::vector<float> points(vertices*4);
        std::vector<Index> indices(count);
        if (!readBytes(points.data(), points.size()*sizeof(float)) ||
            !readBytes(indices.data(), indices.size()*sizeof(Index))) return false;
        for (float value : points) if (!std::isfinite(value)) return false;
        for (auto index : indices) if (index >= static_cast<unsigned>(vertices)) return false;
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
        glBufferData(GL_ELEMENT_ARRAY_BUFFER, indices.size()*sizeof(Index), indices.data(), GL_STATIC_DRAW);
        glBindVertexArray(quad);
        glBindBuffer(GL_ARRAY_BUFFER, 0);
        return glGetError() == GL_NO_ERROR;
    }

    bool attachDepth(NSString *clear, GLuint framebuffer, int w, int h,
                     size_t& storage, size_t limit) {
        if (instances) {
            if (![clear isKindOfClass:[NSString class]]) return false;
            premultiplied = [clear isEqual:@"particles-premultiplied"];
            return premultiplied || [clear isEqual:@"particles"];
        }
        if (!clear) return true;
        if (![clear isKindOfClass:[NSString class]] || !vao ||
            !([clear isEqual:@"transparent-additive"] || [clear isEqual:@"black"] || [clear isEqual:@"transparent"] ||
              [clear isEqual:@"transparent-msaa2"] || [clear isEqual:@"transparent-msaa4"] ||
              [clear isEqual:@"transparent-premultiplied"] || [clear isEqual:@"transparent-replace"])) return false;
        opaque = [clear isEqual:@"black"];
        replaceColor = [clear isEqual:@"transparent-replace"];
        premultiplied = [clear isEqual:@"transparent-premultiplied"];
        additive = [clear isEqual:@"transparent-additive"];
        doubleSided = [clear isEqual:@"transparent-msaa4"];
        const GLsizei samples = doubleSided ? 4 : [clear isEqual:@"transparent-msaa2"] ? 2 : 0;
        // The single-sample color target is already charged by TargetPool.
        storage += size_t(w)*h*sizeof(float)*(samples ? samples * 2 : 1);
        if (storage > limit) return false;
        glGenRenderbuffers(1, &depth);
        if (!depth) return false;
        glBindRenderbuffer(GL_RENDERBUFFER, depth);
        if (samples) {
            GLint limitSamples = 0;
            glGetIntegerv(GL_MAX_SAMPLES, &limitSamples);
            if (limitSamples < samples) return false;
            glRenderbufferStorageMultisample(GL_RENDERBUFFER, samples, GL_DEPTH_COMPONENT32F, w, h);
            GLuint color = 0;
            glGenRenderbuffers(1, &color);
            glGenFramebuffers(1, &multisample);
            if (!color || !multisample) return false;
            glBindRenderbuffer(GL_RENDERBUFFER, color);
            glRenderbufferStorageMultisample(GL_RENDERBUFFER, samples, GL_RGBA8, w, h);
            GLint actual = 0;
            glGetRenderbufferParameteriv(GL_RENDERBUFFER, GL_RENDERBUFFER_SAMPLES, &actual);
            if (actual != samples) return false;
            glBindFramebuffer(GL_FRAMEBUFFER, multisample);
            glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, color);
        } else {
            glRenderbufferStorage(GL_RENDERBUFFER, GL_DEPTH_COMPONENT32F, w, h);
        }
        glBindRenderbuffer(GL_RENDERBUFFER, 0);
        glBindFramebuffer(GL_FRAMEBUFFER, multisample ? multisample : framebuffer);
        glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, depth);
        const bool valid = glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE;
        glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, 0);
        return valid && glGetError() == GL_NO_ERROR;
    }

    void render(GLuint quad, GLuint framebuffer, GLuint input, int width, int height) const {
        glBindFramebuffer(GL_FRAMEBUFFER, multisample ? multisample : framebuffer);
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
            glDepthFunc(multisample ? GL_LESS : GL_LEQUAL);
            // An animated surface writes the nearest texel, including its original alpha.
            if (replaceColor) {
                glDisable(GL_BLEND);
            } else {
                glEnable(GL_BLEND);
                glBlendFunc((premultiplied || additive) ? GL_ONE : GL_SRC_ALPHA,
                            additive ? GL_ONE : GL_ONE_MINUS_SRC_ALPHA);
            }
        } else if (particleBase) {
            // Blend each sprite into the retained RGBA8 surface, including overlaps.
            glBindFramebuffer(GL_READ_FRAMEBUFFER, particleBase);
            glBlitFramebuffer(0, 0, width, height, 0, 0, width, height, GL_COLOR_BUFFER_BIT, GL_NEAREST);
            glBindFramebuffer(GL_READ_FRAMEBUFFER, framebuffer);
        } else {
            glClear(GL_COLOR_BUFFER_BIT);
        }
        if (pointCount) {
            glBindVertexArray(vao);
            glEnable(GL_PROGRAM_POINT_SIZE);
            glEnable(GL_BLEND);
            glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
            glDrawArrays(GL_POINTS, 0, pointCount);
            glDisable(GL_BLEND);
            glDisable(GL_PROGRAM_POINT_SIZE);
            glBindVertexArray(quad);
        } else if (instances) {
            glEnable(GL_BLEND);
            glBlendFunc(premultiplied ? GL_ONE : GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
            glBindVertexArray(vao);
            glDrawElementsInstanced(GL_TRIANGLES, count, indexType, nullptr, instances);
            glBindVertexArray(quad);
            glDisable(GL_BLEND);
        } else if (vao) {
            glBindVertexArray(vao);
            if (doubleSided) {
                // The second material shades only the still-exposed back faces.
                glEnable(GL_CULL_FACE);
                glCullFace(GL_BACK);
                glDrawElements(GL_TRIANGLES, count, indexType, nullptr);
                glCullFace(GL_FRONT);
            }
            if (depthWriteIndices) {
                // Only the leading occluder writes depth. Later surfaces still test against it.
                glDrawElements(GL_TRIANGLES, depthWriteIndices, indexType, nullptr);
                const size_t offset = size_t(depthWriteIndices) *
                    (indexType == GL_UNSIGNED_INT ? sizeof(uint32_t) : sizeof(uint16_t));
                glDepthMask(GL_FALSE);
                glDrawElements(GL_TRIANGLES, count - depthWriteIndices, indexType,
                               reinterpret_cast<const void*>(offset));
                glDepthMask(GL_TRUE);
            } else {
                glDrawElements(GL_TRIANGLES, count, indexType, nullptr);
            }
            if (doubleSided) {
                glCullFace(GL_BACK);
                glDisable(GL_CULL_FACE);
            }
            glBindVertexArray(quad);
            if (depth) {
                glDisable(GL_DEPTH_TEST);
                glDisable(GL_BLEND);
                glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_RENDERBUFFER, 0);
                if (multisample) {
                    glBindFramebuffer(GL_DRAW_FRAMEBUFFER, framebuffer);
                    glBlitFramebuffer(0, 0, width, height, 0, 0, width, height, GL_COLOR_BUFFER_BIT, GL_NEAREST);
                    glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
                }
            }
        } else {
            glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
        }
    }
};
}
