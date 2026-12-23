struct DualConfig { float backgroundStrength; float skinStrength; uint sampling; uint clampAlpha; float sharpen; uint skinSize; };

float3 sampleAtlas(texture2d<float> lut, sampler sampling, float3 color, uint mode) {
    float slice = color.b * 63.0;
    float3 lower = lut.sample(sampling, atlasCoordinates(floor(slice), color.rg)).rgb;
    if (mode == 2) return lower;
    float3 upper = lut.sample(sampling, atlasCoordinates(ceil(slice), color.rg)).rgb;
    return mix(lower, upper, fract(slice));
}

fragment float4 polarizerFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> mainLut [[texture(1)]],
    texture2d<float> highlights [[texture(2)]], texture2d<float> subjectLut [[texture(4)]],
    texture2d<float> matte [[texture(5)]], sampler sampling [[sampler(0)]]) {
    float4 pixel = source.sample(sampling, in.uv);
    float3 color = pixel.rgb;
    float tone = dot(color, float3(0.299, 0.587, 0.114));
    float3 grade = mix(color, sampleAtlas(mainLut, sampling, color, 1), params.strength);
    float3 light = mix(color, sampleAtlas(highlights, sampling, color, 1), 0.5 * params.strength);
    float3 portrait = mix(color, sampleAtlas(subjectLut, sampling, color, 1), params.strength);
    // This version declares a sky pass, but only the portrait matte reaches the compositor.
    float weight = matte.sample(sampling, float2(in.uv.x, 1.0 - in.uv.y)).r;
    return float4(mix(mix(grade, light, smoothstep(0.7, 0.88, tone)), portrait, weight), pixel.a);
}

fragment float4 paperSoftLightFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> atlas [[texture(1)]],
    texture2d<float> paper [[texture(2)]], sampler sampling [[sampler(0)]]) {
    float4 pixel = source.sample(sampling, in.uv);
    float2 size = float2(params.width, params.height);
    float2 crop = (in.uv - 0.5) * size / max(size.x, size.y);
    float4 layer = paper.sample(sampling, float2(crop.x, -crop.y) + 0.5) * (0.4 * params.strength);
    float3 color = pixel.rgb / (pixel.a + 0.0001);
    float3 grade = mix(color, sampleAtlas(atlas, sampling, color, 1), params.strength);
    // The grade is premultiplied before the blend unpremultiplies both inputs again.
    float3 base = grade * pixel.a / (pixel.a + 0.0001);
    float3 contrast = 2.0 * layer.rgb / (layer.a + 0.0001) - 1.0;
    float3 slope = select(base - base * base, sqrt(base) - base, contrast > 0.0);
    return float4(base + layer.a * contrast * slope, 1.0) * (pixel.a * pixel.a);
}

float4 rgba8Store(float4 color) {
    return rint(saturate(color) * 255.0) / 255.0;
}

fragment float4 steamFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> atlas [[texture(1)]],
    texture2d<float> steam [[texture(2)]], sampler sampling [[sampler(0)]]) {
    float2 size = float2(params.width, params.height);
    float4 pixel = source.read(uint2(in.position.xy));
    float3 graded = mix(pixel.rgb, sampleAtlas(atlas, sampling, pixel.rgb, 1), 0.9 * params.strength * pixel.a);
    float4 base = rgba8Store(float4(graded, pixel.a));
    float2 uv = (in.position.xy - size * float2(0.5, 0.3)) / min(size.x, size.y) + 0.5;
    if (all(uv >= 0.0) && all(uv <= 1.0)) {
        float4 layer = floor(steam.sample(sampling, uv) * (255.0 * params.strength) + 0.5) / 255.0;
        // Preserve the RGBA8 writes between the normal and screen blends.
        float4 normal = rgba8Store(layer + base * (1.0 - layer.a));
        base = rgba8Store(normal + layer * (1.0 - normal));
    }
    return base + pixel * (1.0 - base.a);
}

float4 blendAtlas(float4 pixel, float3 bg, float3 skin, float weight, float strength, constant DualConfig& dual) {
    float3 a = mix(pixel.rgb, bg, strength * dual.backgroundStrength);
    float3 b = mix(pixel.rgb, skin, strength * dual.skinStrength);
    float4 output = float4(mix(a, b, weight), pixel.a);
    return dual.clampAlpha ? clamp(output, 0.0, pixel.a) : output;
}

fragment float4 dualAtlasFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    constant GraphConfig& graph [[buffer(1)]], constant DualConfig& dual [[buffer(2)]],
    texture2d<float> source [[texture(0)]], texture2d<float> background [[texture(1)]],
    texture2d<float> skin [[texture(4)]], texture2d<float> mask [[texture(5)]], sampler sampling [[sampler(0)]]) {
    if (dual.sharpen > 0 && params.stage == 0)
        return graphSharpen(source, sampling, in.uv, params, dual.sharpen);
    float4 pixel = source.sample(sampling, in.uv);
    float weight = mask.sample(sampling, float2(in.uv.x, 1.0 - in.uv.y)).r;
    float3 bg = sampleAtlas(background, sampling, pixel.rgb, dual.sampling);
    float3 face = sampleAtlas(skin, sampling, pixel.rgb, dual.sampling);
    return blendAtlas(pixel, bg, face, weight, params.strength * (graph.alphaWeighted ? pixel.a : 1.0), dual);
}

float3 sampleDualCube(texture3d<float> cube, sampler sampling, float3 color, uint mode) {
    float n = float(cube.get_width());
    float3 uv = clamp(color, 0.0, 1.0);
    if (mode == 2) uv.b = floor(uv.b * (n - 1.0)) / (n - 1.0);
    if (mode != 0) uv = uv * ((n - 1.0) / n) + 0.5 / n;
    return cube.sample(sampling, uv).rgb;
}

fragment float4 dualFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    constant GraphConfig& graph [[buffer(1)]], constant DualConfig& dual [[buffer(2)]],
    texture2d<float> original [[texture(3)]], texture2d<float> source [[texture(0)]], texture3d<float> background [[texture(1)]],
    texture3d<float> skin [[texture(4)]], texture2d<float> mask [[texture(5)]], sampler sampling [[sampler(0)]]) {
    if (dual.sharpen > 0 && params.stage == 0)
        return graphSharpen(source, sampling, in.uv, params, dual.sharpen);
    float4 pixel = source.sample(sampling, in.uv);
    float weight = mask.sample(sampling, float2(in.uv.x, 1.0 - in.uv.y)).r;
    if (graph.detailVariant == 64 && params.stage > 0) {
        // The compositor overlays the premultiplied RGBA8 grain result on the original frame.
        float delta = filmGrain(in.noiseUV, params.seconds, params.strength * 0.7);
        float4 layer = rgba8Store(fma(float4(delta), pixel.aaaa, pixel));
        return layer + original.read(uint2(in.position.xy)) * (1.0 - layer.a);
    }
    float3 bg = sampleDualCube(background, sampling, pixel.rgb, dual.sampling);
    float3 face = sampleDualCube(skin, sampling, pixel.rgb, dual.sampling);
    if (dual.sampling == 0 && graph.alphaWeighted && dual.backgroundStrength == 1 && dual.skinStrength == 1) {
        // VF and 3DL interpolate skin first. Reordering the mix changes 8-bit ties.
        float3 color = mix(face, bg, 1.0 - weight);
        color = mix(pixel.rgb, color, pixel.a);
        return float4(mix(pixel.rgb, color, params.strength), pixel.a);
    }
    return blendAtlas(pixel, bg, face, weight, params.strength * (graph.alphaWeighted ? pixel.a : 1.0), dual);
}

fragment float4 dualCornerFrame(VertexOutput in [[stage_in]],
    constant Parameters& params [[buffer(0)]], constant GraphConfig& graph [[buffer(1)]],
    texture2d<float> source [[texture(0)]], texture2d<float> background [[texture(1)]],
    texture2d<float> overlay [[texture(2)]], texture2d<float> skin [[texture(4)]],
    texture2d<float> mask [[texture(5)]], sampler sampling [[sampler(0)]]) {
    float2 uv = in.position.xy / float2(params.width, params.height);
    float2 flipped = float2(uv.x, 1.0 - uv.y);
    float4 pixel = source.sample(sampling, uv);
    if (params.strength == 0.0) return pixel;
    if (graph.detailVariant == 27u && params.stage == 3) {
        pixel.rgb += filmGrain(in.noiseUV, params.seconds, 0.4 * params.strength);
        return pixel;
    }
    if (params.stage == 0) {
        float3 rgb = pixel.rgb / (pixel.a + 0.0001);
        float weight = mask.sample(sampling, flipped).r;
        float3 color = mix(sampleAtlas(background, sampling, rgb, 1),
                           sampleAtlas(skin, sampling, rgb, 1), weight);
        pixel.rgb = mix(rgb, color, params.strength) * pixel.a;
    } else if (params.stage == 1 && (graph.detailVariant & 2u) != 0u) {
        return graphBilateral(source, sampling, uv, params, true);
    } else if (params.stage == 2 && graph.detailVariant == 15u) {
        float2 wh = float2(params.width, params.height);
        float2 dims = floor(wh / (min(wh.x, wh.y) / 720.0));
        float gain = 0.6 * params.strength * mix(0.65, 1.2, saturate((max(dims.x, dims.y) - 1000.0) / 2000.0));
        float3 result = pixel.rgb * (1.0 + 4.0 * gain);
        constexpr float2 offsets[] = {{-1,0}, {1,0}, {0,1}, {0,-1}};
        for (uint i = 0; i < 4; ++i) {
            float4 other = source.sample(sampling, uv + offsets[i] / dims);
            result -= gain * other.rgb / (other.a + 0.001);
        }
        pixel.rgb = saturate(result);
    } else {
        pixel.rgb *= 1.0 - graph.corner * params.strength * overlay.sample(sampling, flipped).a;
    }
    return pixel;
}

fragment float4 dualLightFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> background [[texture(1)]],
    texture2d<float> grade [[texture(3)]], texture2d<float> skin [[texture(4)]],
    texture2d<float> mask [[texture(5)]], texture2d<float> merged [[texture(2)]],
    sampler sampling [[sampler(0)]]) {
    float2 uv = in.uv;
    float2 step = 2.0 / float2(params.width, params.height);
    uint stage = params.stage;
    if (stage == 0) {
        float4 pixel = source.sample(sampling, uv);
        float weight = mask.sample(sampling, float2(uv.x, 1.0 - uv.y)).r;
        float3 color = mix(sampleAtlas(background, sampling, pixel.rgb, 2),
                           sampleAtlas(skin, sampling, pixel.rgb, 2), weight);
        return float4(mix(pixel.rgb, mix(pixel.rgb, color, pixel.a), params.strength), pixel.a);
    }
    return softLightPass(source, grade, merged, sampling, uv, step, stage - 1, params.strength, false);
}

float3 recolorHue(float3 color, float3 donor) {
    float hi = max3(donor.r, donor.g, donor.b);
    float lo = min3(donor.r, donor.g, donor.b);
    float chroma = hi - lo;
    float hue = 0;
    if (chroma > 0) {
        if (hi == donor.r) hue = (donor.g - donor.b) / chroma;
        else if (hi == donor.g) hue = 2.0 + (donor.b - donor.r) / chroma;
        else hue = 4.0 + (donor.r - donor.g) / chroma;
    }
    float3 wheel = abs(6.0 * fract((hue + float3(0,4,2)) / 6.0) - 3.0);
    float maxC = max3(color.r,color.g,color.b);
    float minC = min3(color.r,color.g,color.b);
    return mix(float3(minC), float3(maxC), saturate(wheel - 1.0));
}

float4 gammaGauss(texture2d<float> source, sampler sampling, float2 uv, float2 step, uint radius) {
    float4 center = pow(source.sample(sampling, uv), 2.2) * 0.099735;
    float4 acc = 0;
    float norm = 0.099735;
    for (uint i = 1; i <= radius; ++i) {
        float d = float(i) / float(radius) * 15.0;
        float weight = 0.099735 * exp(-0.03125 * d * d);
        acc += pow(source.sample(sampling, uv + float(i)*step), 2.2) * weight;
        acc += pow(source.sample(sampling, uv - float(i)*step), 2.2) * weight;
        norm += 2 * weight;
    }
    float4 c = pow((acc + center) / norm, 1.0 / 2.2);
    return float4(min(c.rgb,c.a), c.a);
}
fragment float4 atmosphericFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> grade [[texture(1)]],
    texture2d<float> soft [[texture(2)]], texture2d<float> base [[texture(3)]],
    sampler sampling [[sampler(0)]]) {
    uint stage = params.stage;
    float2 uv = in.uv;
    float2 size = float2(params.width, params.height);
    float strength = params.strength;
    if (stage < 4 || stage == 5 || stage == 6) {
        bool horizontal = stage == 0 || stage == 2 || stage == 5;
        float2 step = (horizontal ? float2(1,0) : float2(0,1)) * min(size.x, size.y) / (size * 720.0);
        return gammaGauss(source, sampling, uv, step, stage < 2 ? 4 : stage < 4 ? 28 : 2);
    }
    float4 layer = source.sample(sampling,uv);
    float4 c = layer;
    if (stage == 4 || stage == 7) {
        c = base.sample(sampling, uv);
        float3 dst = c.rgb / (c.a + 0.0001);
        float3 src = layer.rgb / (layer.a + 0.0001);
        float3 blend = stage == 4 ? 1.0 - (1.0 - dst) * (1.0 - src) : recolorHue(dst, src);
        c.rgb = mix(c.rgb, blend * c.a, layer.a * strength);
        if (stage == 7) return c;
    }
    float3 rgb = c.rgb / (c.a + 0.0001);
    float3 mapped = sampleAtlas(stage == 4 ? soft : grade, sampling, rgb, 1);
    return float4(mix(rgb,mapped,stage == 4 ? strength * 0.8 : strength) * c.a,c.a);
}

// Different quad diagonals shift texel interpolation enough to affect the Sobel stage.
vertex VertexOutput vintageVertex(uint index [[vertex_id]], constant Parameters& params [[buffer(0)]]) {
    constexpr float2 film[] = {{-1, 1}, {1, 1}, {1, -1}, {-1, -1}, {-1, 1}, {1, -1}};
    constexpr float2 detail[] = {{-1, 1}, {-1, -1}, {1, 1}, {1, 1}, {-1, -1}, {1, -1}};
    bool detailMesh = (params.stage > 0 && params.stage <= 4) || params.stage == 9;
    float2 p = detailMesh ? detail[index] : film[index];
    return {float4(p, 0, 1), float2((p.x + 1) * 0.5, (1 - p.y) * 0.5), (p + 1.0) * 0.5};
}

float4 vintageDetail(texture2d<float> source, sampler sampling, float2 uv, float2 step, int radius) {
    float4 sum = source.sample(sampling, uv);
    float norm = 1;
    for (int i = 1; i <= radius; ++i) {
        float weight = exp(-float(i) / 224.0);
        float2 offset = step * float(i);
        sum += source.sample(sampling, uv + offset) * weight;
        sum += source.sample(sampling, uv - offset) * weight;
        norm += weight * 2.0;
    }
    return sum / norm;
}

float4 vintageSmooth(texture2d<float> source, sampler sampling, float2 uv, float2 step) {
    const float weights[] = {1.0, exp(-0.125), exp(-0.5)};
    float norm = 1.0 + (weights[1] + weights[2]) * 2.0;
    float4 color = 0;
    for (int x = -2; x <= 2; ++x) {
        for (int y = -2; y <= 2; ++y) {
            float weight = weights[abs(x)] / norm * weights[abs(y)] / norm;
            color += source.sample(sampling, uv + float2(x,y) * step) * weight;
        }
    }
    return color;
}

float vintageEdge(texture2d<float> source, sampler sampling, float2 uv, float2 step) {
    float luma[9];
    for (int i = 0; i < 9; ++i) {
        float2 offset = float2(i % 3 - 1, i / 3 - 1) * step;
        luma[i] = dot(source.sample(sampling, uv + offset).rgb, float3(0.299, 0.587, 0.114));
    }
    float x = luma[0] + 2.0 * luma[3] + luma[6] - luma[2] - 2.0 * luma[5] - luma[8];
    float y = luma[0] + 2.0 * luma[1] + luma[2] - luma[6] - 2.0 * luma[7] - luma[8];
    return abs(x) + abs(y);
}

fragment float4 vintageFrame(VertexOutput in [[stage_in]], constant Parameters& params [[buffer(0)]],
    texture2d<float> source [[texture(0)]], texture2d<float> atlas [[texture(1)]],
    texture2d<float> detail [[texture(2)]], texture2d<float> base [[texture(3)]],
    sampler sampling [[sampler(0)]]) {
    uint stage = params.stage;
    bool flip = stage == 0 || stage == 4 || stage == 6 || stage == 8 || stage == 9 || stage == 11;
    float2 uv = flip ? in.noiseUV : in.uv;
    float2 size = float2(params.width, params.height);
    float strength = params.strength;
    if (stage == 0) {
        float4 pixel = source.sample(sampling, uv);
        float3 grade = sampleAtlas(atlas, sampling, pixel.rgb, 2);
        return float4(mix(pixel.rgb, mix(pixel.rgb, grade, pixel.a), strength), pixel.a);
    }
    bool horizontal = stage % 2 == 1;
    if (stage <= 4) {
        float2 axis = horizontal ? float2(1,0) : float2(0,1);
        float4 blurred = vintageDetail(source, sampling, uv, axis * strength * 0.5 / size, stage < 3 ? 1 : 2);
        if (stage < 4) return blurred;
        float4 first = detail.sample(sampling, uv);
        float4 original = base.sample(sampling, uv);
        float4 sharp = first + (first - blurred) * (0.525 * strength);
        return mix(original, sharp, strength * 0.5) * original.a;
    }
    if (stage <= 8) {
        float4 blurred = blurAxis(source, sampling, uv, params, horizontal, stage < 7 ? 0.025 : 0.05, false);
        if (horizontal) return blurred;
        return blurred * base.sample(sampling, uv).a;
    }
    // The zero-displacement pass still changes the surface orientation.
    if (stage == 9) return source.sample(sampling, uv);
    if (stage == 10) return vintageSmooth(source, sampling, uv, 3.0 / size);
    float4 original = base.sample(sampling, uv);
    float3 residual = original.rgb - source.sample(sampling, uv).rgb;
    float edge = vintageEdge(source, sampling, uv, 3.0 / size);
    return float4(original.rgb + residual * 0.9 * strength * edge, original.a);
}
