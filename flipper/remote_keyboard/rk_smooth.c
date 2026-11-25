#include "rk_smooth.h"

#include <string.h>

/* Signed difference of two wrapping millisecond times */
static int32_t rk_smooth_since(uint32_t now, uint32_t then) {
    return (int32_t)(now - then);
}

static int8_t rk_smooth_clamp(int32_t value) {
    if(value > 127) return 127;
    if(value < -127) return -127;
    return (int8_t)value;
}

/* Share of `total` for this step, rounded to the nearest whole count */
static int32_t rk_smooth_share(int32_t total, uint32_t steps) {
    int32_t half = (int32_t)steps / 2;
    return total >= 0 ? (total + half) / (int32_t)steps : -((-total + half) / (int32_t)steps);
}

void rk_smooth_init(RkSmoother* smoother) {
    memset(smoother, 0, sizeof(*smoother));
    smoother->gap = RK_SMOOTH_GAP_DEFAULT_MS;
}

void rk_smooth_add(RkSmoother* smoother, int8_t dx, int8_t dy, uint32_t now) {
    if(dx == 0 && dy == 0) return;
    bool was_pending = rk_smooth_pending(smoother);

    bool new_burst = true;
    if(smoother->started) {
        new_burst = rk_smooth_since(now, smoother->last_report) >= RK_SMOOTH_BURST_MS;
        int32_t gap = rk_smooth_since(now, smoother->last_burst);
        if(new_burst && gap > 0 && gap < RK_SMOOTH_IDLE_MS) {
            // Moving average over about four bursts
            smoother->gap = (smoother->gap * 3 + (uint32_t)gap + 2) / 4;
        }
    }
    smoother->started = true;
    smoother->last_report = now;
    if(new_burst) smoother->last_burst = now;

    smoother->dx += dx;
    smoother->dy += dy;

    // Spread everything pending over the time until the next burst is expected.
    // Within a burst, keep the remaining steps: the burst started the window.
    if(new_burst || !was_pending) {
        uint32_t window = smoother->gap;
        if(window < RK_SMOOTH_WINDOW_MIN_MS) window = RK_SMOOTH_WINDOW_MIN_MS;
        if(window > RK_SMOOTH_WINDOW_MAX_MS) window = RK_SMOOTH_WINDOW_MAX_MS;
        smoother->steps_left = window / RK_SMOOTH_STEP_MS;
    }
    // First step right away when starting to move
    if(!was_pending) smoother->next_step = now;
}

bool rk_smooth_pending(const RkSmoother* smoother) {
    return smoother->dx != 0 || smoother->dy != 0;
}

uint32_t rk_smooth_wait_ms(const RkSmoother* smoother, uint32_t now) {
    int32_t wait = rk_smooth_since(smoother->next_step, now);
    return wait > 0 ? (uint32_t)wait : 0;
}

static void rk_smooth_take(RkSmoother* smoother, int32_t x, int32_t y, int8_t* dx, int8_t* dy) {
    *dx = rk_smooth_clamp(x);
    *dy = rk_smooth_clamp(y);
    smoother->dx -= *dx;
    smoother->dy -= *dy;
    if(!rk_smooth_pending(smoother)) smoother->steps_left = 0;
}

bool rk_smooth_step(RkSmoother* smoother, uint32_t now, int8_t* dx, int8_t* dy) {
    if(!rk_smooth_pending(smoother) || rk_smooth_wait_ms(smoother, now) > 0) return false;

    uint32_t steps = smoother->steps_left > 0 ? smoother->steps_left : 1;
    rk_smooth_take(
        smoother,
        rk_smooth_share(smoother->dx, steps),
        rk_smooth_share(smoother->dy, steps),
        dx,
        dy);
    // The last step sends whatever is left (a clamped step leaves the rest for more)
    if(rk_smooth_pending(smoother) && smoother->steps_left > 1) smoother->steps_left--;

    // Fall behind (e.g. a slow USB send) without bunching up the following steps
    smoother->next_step += RK_SMOOTH_STEP_MS;
    if(rk_smooth_since(now, smoother->next_step) > 0) smoother->next_step = now;
    return true;
}

bool rk_smooth_flush(RkSmoother* smoother, int8_t* dx, int8_t* dy) {
    if(!rk_smooth_pending(smoother)) return false;
    rk_smooth_take(smoother, smoother->dx, smoother->dy, dx, dy);
    return true;
}
