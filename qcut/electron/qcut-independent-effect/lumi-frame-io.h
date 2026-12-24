#pragma once
#include <algorithm>
#include <cerrno>
#include <cstdint>
#include <sys/uio.h>
#include <unistd.h>
#include <vector>

namespace multipass {

// The pipe carries top-down pixels. Gather and scatter GL rows in wire order
// so neither direction needs a second full-frame memory pass.
class FrameRows {
    std::vector<iovec> rows;
    const size_t stride;

    bool transfer(int fd, ssize_t (*operation)(int, const iovec *, int)) {
        size_t offset = 0;
        while (offset < rows.size() * stride) {
            size_t first = offset / stride;
            size_t skip = offset % stride;
            iovec *batch = rows.data() + first;
            iovec saved = *batch;
            batch->iov_base = static_cast<uint8_t *>(saved.iov_base) + skip;
            batch->iov_len -= skip;
            int count = int(std::min<size_t>(128, rows.size() - first));
            ssize_t bytes = operation(fd, batch, count);
            *batch = saved;
            if (bytes < 0 && errno == EINTR) continue;
            if (bytes <= 0) return false;
            offset += size_t(bytes);
        }
        return true;
    }

public:
    FrameRows(uint8_t *pixels, int width, int height)
        : rows(height), stride(size_t(width) * 4) {
        for (size_t i = 0; i < rows.size(); ++i)
            rows[i] = {pixels + (rows.size() - i - 1) * stride, stride};
    }

    bool receive() { return transfer(STDIN_FILENO, readv); }
    bool send() { return transfer(STDOUT_FILENO, writev); }
};

}
