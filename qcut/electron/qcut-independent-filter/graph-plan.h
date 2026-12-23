#pragma once

constexpr bool isDualSoftLight(uint32_t variant) {
    return variant == 16 || variant == 17;
}

struct GraphStage {
    uint32_t width, height;
    float sampleWidth, sampleHeight;
    int source, base;
    int overlay = -1;
    int reuse = -1;
};

std::vector<GraphStage> makeGraphPlan(uint32_t kind, uint32_t variant, uint32_t width, uint32_t height, bool dualSharpen = false) {
    if (kind == 21) {
        // Three detail targets follow the aspect ratio. The later blur nodes use fixed portrait surfaces.
        double scale = 1280.0 / std::min(width, height);
        if (std::max(width, height) * scale * 0.484 > 4096.0)
            throw std::runtime_error("Vintage detail surface exceeds texture limits");
        uint32_t detailWidth = uint32_t(width * scale * 0.484);
        uint32_t detailHeight = uint32_t(height * scale * 0.484);
        std::vector<GraphStage> plan;
        for (int index = 0; index < 12; ++index) {
            bool detail = index >= 1 && index <= 4;
            bool portrait = index == 5 || index == 7 || index == 10;
            bool scaled = index >= 5 && index <= 10;
            uint32_t w = detail && index < 4 ? detailWidth : portrait ? 720 : width;
            uint32_t h = detail && index < 4 ? detailHeight : portrait ? 1280 : height;
            plan.push_back({w, h, float(detail ? detailWidth : scaled ? std::floor(width * scale) : width),
                                  float(detail ? detailHeight : scaled ? std::floor(height * scale) : height), index - 1, -1});
        }
        plan[4].overlay = 2;
        plan[4].base = 0;
        plan[6].base = 4;
        plan[8].base = 6;
        plan[11].base = 9;
        plan[3].reuse = 1;
        for (uint32_t index : {6u, 9u}) plan[index].reuse = 0;
        for (uint32_t index : {7u, 10u}) plan[index].reuse = 5;
        for (uint32_t index : {8u, 11u}) plan[index].reuse = 4;
        return plan;
    }
    if (kind == 20) {
        // Three separable blurs. Keep the first and second composites for screen and hue blends.
        std::vector<GraphStage> plan;
        for (int index = 0; index < 9; ++index)
            plan.push_back({width, height, float(width), float(height), index - 1, -1});
        plan[4].base = 1;
        plan[7].base = 4;
        for (uint32_t index : {2u, 4u, 8u}) plan[index].reuse = 0;
        for (uint32_t index : {5u, 7u}) plan[index].reuse = 1;
        plan[6].reuse = 3;
        return plan;
    }
    constexpr uint32_t counts[] = {1, 2, 3, 2, 5, 1, 4, 7, 11, 1, 2, 1, 12, 17, 1, 1, 6, 10, 1};
    if (kind >= std::size(counts)) throw std::runtime_error("Unknown graph topology");
    std::vector<GraphStage> plan;
    uint32_t count = kind == 11 && dualSharpen ? 2 : counts[kind];
    if (kind == 11 && isDualSoftLight(variant)) {
        if (dualSharpen) throw std::runtime_error("Unexpected pre-sharpen stage");
        const double scale = variant == 17 ? 720.0 / std::min(width, height) : 1.0;
        const double sampleWidth = width * scale, sampleHeight = height * scale;
        if (sampleWidth / 2 > 4096 || sampleHeight / 2 > 4096)
            throw std::runtime_error("Soft light working surface exceeds texture limits");
        for (int index = 0; index < 12; ++index) {
            const bool reduced = index > 0 && index < 11;
            plan.push_back({reduced ? std::max(1u, uint32_t(sampleWidth / 2)) : width,
                            reduced ? std::max(1u, uint32_t(sampleHeight / 2)) : height,
                            float(sampleWidth), float(sampleHeight), index - 1, index >= 6 ? 0 : -1});
        }
        plan.back().overlay = 6;
        return plan;
    }
    if (kind == 11 && variant == 64) {
        if (dualSharpen) throw std::runtime_error("Unexpected pre-sharpen stage");
        count = 2;
    } else if (kind == 11 && variant != 0) {
        if (dualSharpen || (variant != 3 && variant != 9 && variant != 11 && variant != 15 && variant != 27))
            throw std::runtime_error("Invalid dual corner topology");
        count = (variant == 27 || variant == 15) ? 4 : variant == 11 ? 3 : 2;
    }
    for (uint32_t index = 0; index < count; ++index)
        plan.push_back({width, height, float(width), float(height), int(index) - 1, -1});
    if (kind == 17) {
        // Keep the first composite and the first blur for their later blend passes.
        const double scale = std::min(width, height) / 720.0;
        for (uint32_t index = 2; index < 6; ++index) {
            plan[index].sampleWidth = std::floor(width / scale);
            plan[index].sampleHeight = std::floor(height / scale);
        }
        plan[5].base = 3;
        plan[9].base = 1;
        for (uint32_t index : {2u, 5u, 7u, 9u}) plan[index].reuse = 0;
        for (uint32_t index : {6u, 8u}) plan[index].reuse = 3;
        return plan;
    }
    if (kind == 12) {
        // Only the edge and blur targets have fixed dimensions. The merge stays full size.
        for (uint32_t index : {0u, 1u, 2u, 3u, 4u, 6u, 7u, 8u, 9u}) {
            plan[index].width = 429;
            plan[index].height = 762;
        }
        plan[10].overlay = 5;
        return plan;
    }
    const bool detail = kind == 16 || kind == 13 || kind == 4 || kind == 7 || kind == 8;
    if (!detail) return plan;
    const uint32_t offset = kind == 7 ? 2 : kind == 8 ? 6 : 0;
    const bool resample = kind == 4 && variant == 2;
    const double standard = resample ? 900.0 : kind == 8 ? 550.0 : (kind == 7 || variant == 1) ? 520.0 : 1000.0;
    const double longest = std::max(width, height);
    const double scale = longest > 1000 ? standard / 1000.0 * 1.1 : standard / longest;
    const uint32_t workingWidth = std::max(1u, uint32_t(width * scale));
    const uint32_t workingHeight = std::max(1u, uint32_t(height * scale));
    if (resample) {
        // Both fractional blur radii truncate to zero. Only the size changes survive.
        plan.resize(3);
        plan[0].width = workingWidth;
        plan[0].height = workingHeight;
        return plan;
    }
    for (uint32_t index = offset; index < offset + 4; ++index) {
        plan[index].sampleWidth = workingWidth;
        plan[index].sampleHeight = workingHeight;
        if (index < offset + 3) {
            plan[index].width = workingWidth;
            plan[index].height = workingHeight;
        }
    }
    plan[offset + 3].base = offset + 1;
    if (kind == 13) {
        for (uint32_t index = 6; index < 16; ++index) {
            plan[index].width = std::max(1u, width / 2);
            plan[index].height = std::max(1u, height / 2);
        }
        plan[11].base = 5;
        plan[16].base = 5;
        plan[16].overlay = 11;
        // The two blur chains alternate targets. Preserve the merge until the final pass.
        plan[2].reuse = 0;
        plan[5].reuse = 3;
        for (uint32_t index : {8u, 10u, 12u, 14u}) plan[index].reuse = 6;
        for (uint32_t index : {9u, 11u}) plan[index].reuse = 7;
        plan[15].reuse = 13;
        plan[16].reuse = 4;
    }
    if (kind == 8) {
        // Shared render targets have the detail camera's dimensions before any pass runs.
        for (uint32_t index : {1u, 4u}) {
            plan[index].width = workingWidth;
            plan[index].height = workingHeight;
        }
        for (uint32_t index : {0u, 1u, 3u, 4u}) {
            const double factor = index < 2 ? 0.5 : 0.35;
            plan[index].sampleWidth = std::max(1u, uint32_t(width * factor));
            plan[index].sampleHeight = std::max(1u, uint32_t(height * factor));
        }
        plan[2].source = -1;
        plan[2].base = 1;
        plan[5].source = -1;
        plan[5].base = 4;
    }
    return plan;
}
