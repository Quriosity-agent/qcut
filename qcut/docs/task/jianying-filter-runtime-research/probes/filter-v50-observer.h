#pragma once
#include <array>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <dlfcn.h>
#include <string>
#include <vector>

namespace {
struct alignas(8) ObservedTensor {
    void *data = nullptr;
    int32_t layout = 0, type = 0;
    std::array<int32_t, 4> shape{};
    int32_t fraction = 0, pad = 0;
    std::string name;
};
static_assert(sizeof(ObservedTensor) == 64);
template <typename T> T sensor(const char *name) {
    return reinterpret_cast<T>(dlsym(RTLD_DEFAULT, name));
}
// Read the finished invocation before its activation pool is reused for the next input.
void readPreviousSkinStep(void *engine) {
    if (!engine)
        return;
    auto getNetwork = sensor<void *(*)(void *)>("_ZN6BYTENN16ByteNNEngineImpl10GetNetworkEv");
    auto layerCount = sensor<int (*)(void *)>("_ZN6BYTENN10LabNetWork9GetLayersEv");
    auto layerName = sensor<std::string (*)(void *, int)>("_ZN6BYTENN10LabNetWork12GetLayerNameEi");
    auto read = sensor<int (*)(void *, ObservedTensor &)>(
        "_ZN6BYTENN10LabNetWork13GetTensorDataERNS_6TensorE");
    auto size = sensor<size_t (*)(const ObservedTensor *)>("_ZNK6BYTENN6Tensor11GetByteSizeEv");
    const auto *root = std::getenv("JY_BYTENN_CAPTURE_DIR");
    if (!getNetwork || !layerCount || !layerName || !read || !size || !root)
        return;
    auto network = getNetwork(engine);
    Dl_info info{};
    if (!network || !dladdr(*reinterpret_cast<void **>(network), &info) || !info.dli_sname)
        return;
    if (std::string(info.dli_sname).find("LabNetWork") == std::string::npos ||
        layerCount(network) != 158)
        return;
    static unsigned sample = 0;
    std::array<ObservedTensor, 6> outputs;
    for (int index = sample ? 152 : 0; index < 158; index++) {
        ObservedTensor t;
        t.name = layerName(network, index);
        if (read(network, t) || !t.data)
            return;
        if (!sample)
            std::fprintf(stderr, "COUNTS %d %s %d %d %d %d %d %d\n", index, t.name.c_str(), t.type,
                         t.fraction, t.shape[0], t.shape[1], t.shape[2], t.shape[3]);
        if (index >= 152)
            outputs[index - 152] = t;
    }
    if (outputs[3].name != "classifier" || outputs[4].name != "up4" || outputs[5].name != "prob")
        return;
    static const std::array<int, 6> fractions{4, 4, 4, 3, 3, 0};
    static const std::array<int, 6> channels{16, 16, 16, 1, 1, 1};
    static const std::array<int, 6> scales{4, 2, 2, 2, 1, 1};
    int h = outputs[5].shape[1], w = outputs[5].shape[2];
    if (!((h == 128 && w == 224) || (h == 224 && w == 128)))
        return;
    for (int k = 0; k < 6; k++) {
        const auto &t = outputs[k];
        if (t.shape != std::array<int, 4>{1, h / scales[k], w / scales[k], channels[k]} ||
            t.type != (k == 5 ? 4 : 1) || t.fraction != fractions[k])
            return;
        if (size(&t) != t.shape[1] * t.shape[2] * t.shape[3] * t.type)
            return;
    }
    const auto path = std::string(root) + "/activations.bin";
    if (auto f = std::fopen(path.c_str(), sample == 0 ? "wb" : "ab")) {
        for (const auto &t : outputs) {
            if (std::fwrite(t.data, 1, size(&t), f) != size(&t)) {
                std::fclose(f);
                return;
            }
        }
        if (std::fclose(f) == 0)
            std::fprintf(stderr, "OBSERVATION %u\n", sample++);
    }
}
} // namespace
