#pragma once

namespace multipass {
struct History {
    GLuint framebuffer;
    bool indexed = false;
    int sourceIndex = 0;
    uint32_t populated = 0;
    int width, height, stride;
    int phase = 0, next = 0, valid = 0;
    std::vector<GLuint> slots;

    bool prepare(NSDictionary *entry, GLuint input, int w, int h,
                 const std::vector<Stage>& stages, size_t& bytes) {
        if (![entry isKindOfClass:[NSDictionary class]]) return false;
        int source = [entry[@"source"] intValue], size = [entry[@"depth"] intValue];
        if (entry[@"indexed"] && ![entry[@"indexed"] isKindOfClass:[NSNumber class]]) return false;
        indexed = [entry[@"indexed"] boolValue];
        sourceIndex = source;
        stride = [entry[@"stride"] intValue];
        if (source < 0 || source > int(stages.size()) || size < 1 || size > (indexed ? 24 : 12) ||
            stride < 1 || stride > 1024) return false;
        width = source ? stages[source-1].width : w;
        height = source ? stages[source-1].height : h;
        framebuffer = source ? stages[source-1].framebuffer : target(input);
        bytes += size_t(width)*height*4*size;
        if (!framebuffer || bytes > 256u*1024*1024) return false;
        for (int k=0; k<size; ++k) slots.push_back(texture(width,height));
        return true;
    }

    void begin(uint8_t change) {
        if (!change) {
            phase = next = valid = 0;
            populated = 0;
            return;
        }
        // A repeat redraws the current frame without advancing its predecessors.
        if (indexed || change == 1) return;
        phase = (phase + 1) % stride;
        if (phase) return;
        capture(next);
        next = (next+1) % int(slots.size());
        valid = std::min(valid+1,int(slots.size()));
    }

    void capture(int index) const {
        glBindFramebuffer(GL_READ_FRAMEBUFFER,framebuffer);
        glBindTexture(GL_TEXTURE_2D,slots[index]);
        glCopyTexSubImage2D(GL_TEXTURE_2D,0,0,0,0,0,width,height);
    }

    // The last two stage clock components carry one-based write and read slots.
    // Capture precedes lookup so the first frame can refer to itself.
    GLuint selectFrame(const float *clock, GLuint fallback) {
        for (int i=2; i<=3; ++i)
            if (!(clock[i]>=0 && clock[i]<=slots.size()) || float(int(clock[i]))!=clock[i]) return 0;
        int write = int(clock[2])-1, read = int(clock[3])-1;
        if (write>=0) {
            glActiveTexture(GL_TEXTURE0);
            capture(write);
            populated |= 1u<<write;
        }
        return read>=0 && (populated & (1u<<read)) ? slots[read] : fallback;
    }

    GLuint sample(int age, GLuint fallback) const {
        if (age > valid) return fallback;
        int n = int(slots.size());
        return slots[(next+n-age)%n];
    }
};
}
