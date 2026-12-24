#pragma once

namespace multipass {

struct VectorTracks {
    struct Binding {
        GLint location;
        int width;
        int count;
        size_t offset;
    };
    std::vector<Binding> bindings;

    bool prepare(GLuint program, NSArray *tracks, size_t& floats) {
        if (!tracks) return true;
        if (![tracks isKindOfClass:[NSArray class]] || tracks.count > 4) return false;
        for (NSDictionary *track in tracks) {
            if (![track isKindOfClass:[NSDictionary class]]) return false;
            NSString *name = track[@"name"];
            NSNumber *count = track[@"count"], *width = track[@"width"];
            if (![name isKindOfClass:[NSString class]] || !name.length || name.length > 64 ||
                ![count isKindOfClass:[NSNumber class]] || ![width isKindOfClass:[NSNumber class]]) return false;
            double n = count.doubleValue, components = width.doubleValue;
            if (!(n >= 1 && n <= 512) || n != int(n) ||
                (components != 3 && components != 4)) return false;
            const char *key = name.UTF8String;
            if (!key || std::strlen(key) != name.length ||
                std::strspn(key, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789") != name.length)
                return false;
            GLuint index = GL_INVALID_INDEX;
            glGetUniformIndices(program, 1, &key, &index);
            if (index == GL_INVALID_INDEX) return false;
            GLint type = 0, length = 0;
            glGetActiveUniformsiv(program, 1, &index, GL_UNIFORM_TYPE, &type);
            glGetActiveUniformsiv(program, 1, &index, GL_UNIFORM_SIZE, &length);
            if (length != int(n) || type != (components == 3 ? GL_FLOAT_VEC3 : GL_FLOAT_VEC4)) return false;
            const GLint location = glGetUniformLocation(program, key);
            if (location < 0) return false;
            for (const auto& binding : bindings)
                if (binding.location == location) return false;
            bindings.push_back({location, int(components), int(n), floats});
            floats += size_t(n * components);
            if (floats > 16384) return false;
        }
        return true;
    }

    void bind(const float *packet) const {
        for (const auto& b : bindings) {
            if (b.width == 3) glUniform3fv(b.location, b.count, packet + b.offset);
            else glUniform4fv(b.location, b.count, packet + b.offset);
        }
    }
};

}
