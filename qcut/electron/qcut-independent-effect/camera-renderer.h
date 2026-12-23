#pragma once
#include "camera-lens.h"
#include "camera-rewind.h"

namespace camera {
static int run(NSDictionary *config) {
    int w = [config[@"width"] intValue], h = [config[@"height"] intValue];
    if (w < 1 || h < 1 || w > 16384 || h > 16384 || w*h > 4096*4096) return 2;
    NSString *kind = config[@"camera"];
    if (![kind isKindOfClass:[NSString class]]) return 11;
    const bool rewind = [kind isEqualToString:@"rewind-view"];
    const bool bubble = [kind isEqualToString:@"bubble-lens"];
    if (!rewind && !bubble && ![kind isEqualToString:@"hex-lens"]) return 11;
    std::vector<float> table(rewind ? w+h : bubble ? 255*128+1 : 0);
    if (!table.empty() && !readBytes(table.data(), sizeof(float)*table.size())) return 10;
    std::vector<Pixel> input(w*h), output(w*h);
    // A frame packet contains the shared TS sample plan, then raw RGBA.
    // Count zero copies the frame at the end of the lens envelope.
    std::array<double, 1024> parameters;
    uint32_t count;
    size_t bytes = input.size()*sizeof(Pixel);
    while (readBytes(&count, sizeof(count))) {
        if (count > parameters.size() || (rewind && count != 30)) return 11;
        if (count && !readBytes(parameters.data(), sizeof(double)*count)) return 10;
        for (int i = 0; i < count; ++i) if (!std::isfinite(parameters[i])) return 11;
        if (!readBytes(input.data(), bytes)) return 5;
        if (rewind) {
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
