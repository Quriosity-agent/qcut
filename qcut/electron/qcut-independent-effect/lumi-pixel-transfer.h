#pragma once
#include "lumi-frame-io.h"
#include <OpenGL/gl3.h>

namespace multipass {

// Only one request is in flight. The frame readback completes before the next upload.
class PixelTransfer {
    const int width, height;
    const size_t bytes;
    GLuint buffers[2] = {};
    std::vector<uint8_t> staging;

    bool transfer(GLenum target, GLbitfield flags) const {
        auto data = static_cast<uint8_t *>(glMapBufferRange(target, 0, bytes, flags));
        if (!data) return false;
        FrameRows rows(data, width, height);
        bool complete = target == GL_PIXEL_PACK_BUFFER ? rows.send() : rows.receive();
        return glUnmapBuffer(target) == GL_TRUE && complete;
    }

    static void allocate(GLenum target, GLuint buffer, size_t size, GLenum usage) {
        glBindBuffer(target, buffer);
        glBufferData(target, size, nullptr, usage);
        glBindBuffer(target, 0);
    }

public:
    PixelTransfer(int w, int h) : width(w), height(h), bytes(size_t(w)*h*4) {}
    PixelTransfer(const PixelTransfer&) = delete;
    PixelTransfer& operator=(const PixelTransfer&) = delete;
    ~PixelTransfer() {
        if (buffers[0]) glDeleteBuffers(2, buffers);
    }

    bool prepare(size_t available) {
        // Small frames cost less to copy. Keep large graphs inside the existing GPU budget.
        if (bytes < 256*1024 || bytes > available/2) {
            staging.resize(bytes);
            return true;
        }
        glGenBuffers(2, buffers);
        allocate(GL_PIXEL_UNPACK_BUFFER, buffers[0], bytes, GL_STREAM_DRAW);
        allocate(GL_PIXEL_PACK_BUFFER, buffers[1], bytes, GL_STREAM_READ);
        return buffers[0] && buffers[1] && glGetError() == GL_NO_ERROR;
    }

    bool upload(GLuint texture) {
        glBindTexture(GL_TEXTURE_2D, texture);
        if (!staging.empty()) {
            if (!FrameRows(staging.data(), width, height).receive()) return false;
            glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, staging.data());
            return true;
        }
        glBindBuffer(GL_PIXEL_UNPACK_BUFFER, buffers[0]);
        bool complete = transfer(GL_PIXEL_UNPACK_BUFFER, GL_MAP_WRITE_BIT | GL_MAP_INVALIDATE_BUFFER_BIT);
        if (complete)
            glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
        // A bound unpack buffer would reinterpret the next video texture pointer as an offset.
        glBindBuffer(GL_PIXEL_UNPACK_BUFFER, 0);
        return complete;
    }

    bool download() {
        if (!staging.empty()) {
            glReadPixels(0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, staging.data());
            return glGetError() == GL_NO_ERROR && FrameRows(staging.data(), width, height).send();
        }
        glBindBuffer(GL_PIXEL_PACK_BUFFER, buffers[1]);
        glReadPixels(0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
        bool complete = glGetError() == GL_NO_ERROR && transfer(GL_PIXEL_PACK_BUFFER, GL_MAP_READ_BIT);
        glBindBuffer(GL_PIXEL_PACK_BUFFER, 0);
        return complete;
    }
};

}
