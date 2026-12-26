#pragma once
#include "camera-push.h"
#include "camera-ramp.h"
#include "camera-exposure.h"

namespace camera {
static int run(NSDictionary *config) {
    int w = [config[@"width"] intValue], h = [config[@"height"] intValue];
    if (w < 1 || h < 1 || w > 16384 || h > 16384 || w*h > 4096*4096) return 2;
    NSString *kind = config[@"camera"];
    if (![kind isKindOfClass:[NSString class]]) return 11;
    const bool rewind = [kind isEqualToString:@"rewind-view"];
    const bool push = [kind isEqualToString:@"radial-push"];
    const bool ramp = [kind isEqualToString:@"ramp-view"];
    const bool turn = [kind isEqualToString:@"turn-view"];
    const bool spring = [kind isEqualToString:@"spring-view"];
    const bool shake = [kind isEqualToString:@"shake-view"];
    const bool exposure = turn || spring || shake;
    const bool bubble = [kind isEqualToString:@"bubble-lens"];
    if (!exposure && !rewind && !ramp && !push && !bubble && ![kind isEqualToString:@"hex-lens"]) return 11;
    std::vector<float> table(exposure || rewind || ramp || push ? w+h : bubble ? 255*128+1 : 0);
    if (!table.empty() && !readBytes(table.data(), sizeof(float)*table.size())) return 10;
    if (exposure || ramp || push || rewind) {
        for (float v : table) if (!std::isfinite(v) || v < -1 || v > 2) return 11;
    }
    std::vector<Pixel> input(w*h), output(w*h);
    // A frame packet contains the shared TS sample plan, then raw RGBA.
    // Count zero copies the frame at the end of the lens envelope.
    std::array<double, 1024> parameters;
    std::vector<Pixel> layer(exposure || ramp || push ? w*h : 0);
    std::vector<Pixel> temp(turn || spring ? w*h : 0);
    TurnRenderer renderer;
    if (turn) renderer.prepare(w,h,table.data());
    uint32_t count;
    size_t bytes = input.size()*sizeof(Pixel);
    while (readBytes(&count, sizeof(count))) {
        if (count > parameters.size() || (rewind && count != 30) || (ramp && count != 18) || (push && count != 2)) return 11;
        if (count && !readBytes(parameters.data(), sizeof(double)*count)) return 10;
        for (uint32_t i = 0; i < count; ++i) if (!std::isfinite(parameters[i])) return 11;
        if (!readBytes(input.data(), bytes)) return 5;
        if (exposure) {
            if (!exposureFrame(input.data(), output.data(), layer.data(), temp.data(), w, h,
                               table.data(), parameters.data(), count, turn, shake, renderer)) return 11;
        } else if (push) {
            double scale = parameters[0], amount = parameters[1];
            if (scale < .5 || scale > 4 || amount < 0 || amount > .5) return 11;
            pushFrame(input.data(), output.data(), layer.data(), w, h, table.data(), table.data()+w, scale, amount);
        } else if (ramp) {
            for (uint32_t i = 0; i < count; ++i) if (std::abs(parameters[i]) > 1000) return 11;
            rampFrame(input.data(), output.data(), layer.data(), w, h, table.data(), table.data()+w, parameters.data());
        } else if (rewind) {
            rewindFrame(input.data(), output.data(), w, h, table.data(), table.data()+w, parameters.data());
        } else if (count) {
            Lens lens;
            if (!lens.prepare(parameters.data(), count, bubble)) return 11;
            lens.draw(input.data(), output.data(), w, h, bubble ? table.data() : nullptr);
        }
        const Pixel *result = count ? output.data() : input.data();
        if (fwrite(result, 1, bytes, stdout) != bytes || fflush(stdout)) return 7;
    }
    return feof(stdin) ? 0 : 8;
}
}
