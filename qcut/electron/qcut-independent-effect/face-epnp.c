/* Five-point EPnP. The last two singular vectors span a near-null plane.
 * Reassociating its sums can rotate that basis and change the winning pose. */
#include <float.h>
#include <math.h>
#include <stddef.h>
#include <string.h>

#if defined(_WIN32)
#define QCUT_API __declspec(dllexport)
#else
#define QCUT_API __attribute__((visibility("default")))
#endif

static void gram(const double *matrix, int rows, int cols, double *out) {
    for (int i = 0; i < cols; ++i) {
        for (int j = i; j < cols; ++j) {
            double sum = 0;
            for (int k = 0; k < rows; ++k) {
                const double *row = matrix + k * cols;
                sum = fma(row[i], row[j], sum);
            }
            out[i * cols + j] = out[j * cols + i] = sum;
        }
    }
}

static double product(const double *a, const double *b, int count) {
    double sum = 0;
    for (int i = 0; i < count; ++i) sum = fma(a[i], b[i], sum);
    return sum;
}

static void rotate(double *a, double *b, int n, double c, double s) {
    for (int k = 0; k < n; ++k) {
        double x = a[k], y = b[k];
        a[k] = fma(s, y, c * x);
        b[k] = fma(c, y, -s * x);
    }
}

static void swap_rows(double *matrix, int n, int i, int j) {
    for (int k = 0; k < n; ++k) {
        double value = matrix[i * n + k];
        matrix[i * n + k] = matrix[j * n + k];
        matrix[j * n + k] = value;
    }
}

// Input and both outputs are transposed. Only the 3x3 solve needs V.
static int factor(double *matrix, int n, double *singular, double *right) {
    if (right) {
        for (int i = 0; i < n * n; ++i) right[i] = (i % (n + 1) == 0);
    }
    for (int i = 0; i < n; ++i) {
        const double *row = matrix + i * n;
        singular[i] = product(row, row, n);
    }
    for (int cycle = 0; cycle < 30; ++cycle) {
        int changed = 0;
        for (int i = 0; i < n - 1; ++i) {
            double *a = matrix + i * n;
            for (int j = i + 1; j < n; ++j) {
                double *b = matrix + j * n;
                double cross = product(a, b, n);
                if (fabs(cross) <= 10 * DBL_EPSILON * sqrt(singular[i] * singular[j])) continue;
                double delta = singular[i] - singular[j];
                double twice = 2 * cross;
                double high = fmax(fabs(twice), fabs(delta));
                double ratio = fmin(fabs(twice), fabs(delta)) / high;
                double length = high * sqrt(fma(ratio, ratio, 1));
                double major = sqrt((length + fabs(delta)) / (2 * length));
                double minor = twice / (2 * length * major);
                double c = delta < 0 ? minor : major;
                double s = delta < 0 ? major : minor;
                rotate(a, b, n, c, s);
                if (right) rotate(right + i * n, right + j * n, n, c, s);
                singular[i] = product(a, a, n);
                singular[j] = product(b, b, n);
                changed = 1;
            }
        }
        if (!changed) break;
    }
    for (int i = 0; i < n; ++i) {
        int largest = i;
        for (int j = i + 1; j < n; ++j) {
            if (singular[j] > singular[largest]) largest = j;
        }
        double magnitude = sqrt(singular[largest]);
        if (!isfinite(magnitude) || magnitude <= DBL_MIN) return 0;
        if (largest != i) {
            swap_rows(matrix, n, i, largest);
            if (right) swap_rows(right, n, i, largest);
            singular[largest] = singular[i];
        }
        singular[i] = magnitude;
        double scale = 1 / magnitude;
        for (int k = 0; k < n; ++k) matrix[i * n + k] *= scale;
    }
    return 1;
}

static int barycentric(const double *points, double *controls, double *alpha) {
    double centered[15], covariance[9], singular[3], right[9], inverse[9];
    for (int i = 0; i < 3; ++i) {
        double total = 0;
        for (int j = 0; j < 5; ++j) total += points[3 * j + i];
        controls[i] = total * .2;
    }
    for (int i = 0; i < 15; ++i) centered[i] = points[i] - controls[i % 3];
    gram(centered, 5, 3, covariance);
    if (!factor(covariance, 3, singular, NULL)) return 0;
    for (int i = 0; i < 9; ++i) {
        controls[i + 3] = fma(sqrt(singular[i / 3] * .2), covariance[i], controls[i % 3]);
        covariance[i] = controls[i + 3] - controls[i % 3];
    }
    if (!factor(covariance, 3, singular, right) || singular[2] <= DBL_EPSILON * singular[0]) return 0;
    for (int i = 0; i < 3; ++i) {
        for (int j = 0; j < 3; ++j) {
            double sum = 0;
            for (int k = 0; k < 3; ++k) {
                double component = covariance[3 * k + j] * (1 / singular[k]);
                sum = fma(component, right[3 * k + i], sum);
            }
            inverse[3 * i + j] = sum;
        }
    }
    for (int i = 0; i < 5; ++i) {
        double *weights = alpha + 4 * i;
        for (int j = 0; j < 3; ++j) {
            weights[j + 1] = product(centered + 3 * i, inverse + 3 * j, 3);
        }
        weights[0] = 1 - (weights[1] + weights[2] + weights[3]);
    }
    return 1;
}

QCUT_API int qcut_effect_face_epnp_basis(const double *points, const double *pixels,
                                        const double *camera, double *controls,
                                        double *alpha, double *basis) {
    if (!points || !pixels || !camera || !controls || !alpha || !basis) return 0;
    if (!barycentric(points, controls, alpha)) return 0;
    double equations[120] = {0}, normal[144], singular[12];
    for (int i = 0; i < 10; ++i) {
        int axis = i % 2;
        double center = camera[axis * 3 + 2], focal = camera[axis * 4];
        if (!(focal > 0)) return 0;
        // Undistortion rounds normalized coordinates to float before projecting.
        double normalized = (float)((pixels[i] - center) / focal);
        double offset = center - (normalized * focal + center);
        for (int j = 0; j < 4; ++j) {
            double weight = alpha[(i / 2) * 4 + j];
            double *column = equations + i * 12 + j * 3;
            column[axis] = focal * weight;
            column[2] = offset * weight;
        }
    }
    gram(equations, 10, 12, normal);
    if (!factor(normal, 12, singular, NULL)) return 0;
    for (int i = 0; i < 4; ++i) {
        memcpy(basis + i * 12, normal + (11 - i) * 12, 12 * sizeof(double));
    }
    return 1;
}
