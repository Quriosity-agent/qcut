#pragma once

namespace multipass {
struct VideoSurface {
    GLuint program = 0, framebuffer = 0;
    GLuint planes[3] = {};
    int width = 0, height = 0;
    bool split = false;

    // Each decoder plane has its own 64-byte stride, even at half width.
    static int pitch(int w) { return (w + 63) & ~63; }

    static GLuint convertProgram() {
        // The decoder uses the opposite strip diagonal from the compositor.
        // Rounding on that diagonal affects sub-texel mask edges after magnification.
        const char *vertex = R"GLSL(#version 410 core
out vec2 vUv;
void main(){
    vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}
)GLSL";
        return loadProgram([NSString stringWithUTF8String:R"GLSL(#version 410 core
uniform sampler2D yPlane, uPlane, vPlane;
uniform bool packedAlpha;
uniform float frameWidth;
in vec2 vUv;
out vec4 pixel;
vec3 convertPlane(float origin) {
    float w = float(textureSize(yPlane,0).x);
    float span = packedAlpha ? frameWidth * .5 : frameWidth;
    float chromaPitch = 2. * float(textureSize(uPlane,0).x);
    float start = origin * frameWidth;
    // Each plane loses one horizontal texel over the full range of the mesh.
    vec2 luma = vec2(start / w + vUv.x * ((span - 1.) / w), vUv.y);
    vec2 chroma = vec2(start / chromaPitch + vUv.x * ((span - 2.) / chromaPitch), vUv.y);
    float y = 1.164 * (texture(yPlane,luma).r * 255. - 16.);
    float cb = texture(uPlane,chroma).r * 255. - 127.5;
    float cr = texture(vPlane,chroma).r * 255. - 127.5;
    return vec3(y + 1.596*cr, y - .392*cb - .813*cr, y + 2.017*cb) / 255.;
}
void main(){
    vec3 color = convertPlane(packedAlpha ? .5 : 0.);
    float alpha = packedAlpha ? dot(convertPlane(0.),vec3(1./3.)) : 1.;
    pixel = vec4(color,alpha);
}
)GLSL"], vertex);
    }

    bool prepare(GLuint conversion, GLuint image, int w, int h, bool packed) {
        if (!conversion || w%2 || h%2) return false;
        program=conversion;
        width=w;
        height=h;
        split=packed;
        framebuffer=target(image);
        if (!framebuffer) return false;
        glUseProgram(program);
        glGenTextures(3,planes);
        const char *names[] = {"yPlane","uPlane","vPlane"};
        for (int j=0;j<3;++j) {
            int d=j?2:1;
            glUniform1i(glGetUniformLocation(program,names[j]),j);
            glBindTexture(GL_TEXTURE_2D,planes[j]);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_LINEAR);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MAG_FILTER,GL_LINEAR);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_WRAP_S,GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
            glTexImage2D(GL_TEXTURE_2D,0,GL_R8,pitch(w/d),h/d,0,GL_RED,GL_UNSIGNED_BYTE,nullptr);
        }
        return true;
    }

    void update(const uint8_t *p) const {
        glPixelStorei(GL_UNPACK_ALIGNMENT,1);
        glUseProgram(program);
        glUniform1i(glGetUniformLocation(program,"packedAlpha"),split);
        glUniform1f(glGetUniformLocation(program,"frameWidth"),width);
        for (int j=0;j<3;++j) {
            int d=j?2:1;
            glActiveTexture(GL_TEXTURE0+j);
            glBindTexture(GL_TEXTURE_2D,planes[j]);
            glTexSubImage2D(GL_TEXTURE_2D,0,0,0,width/d,height/d,GL_RED,GL_UNSIGNED_BYTE,p);
            p+=size_t(width/d)*(height/d);
        }
        glPixelStorei(GL_UNPACK_ALIGNMENT,4);
        glActiveTexture(GL_TEXTURE0);
        draw(program,framebuffer,planes[0],split?width/2:width,height,false,true);
    }
};
}
