#pragma once

/*
 * Pointer smoothing (docs/flipper-app.md#mouse-smoothing).
 *
 * Mouse reports arrive in bursts, once per Bluetooth connection event (often
 * every 30 ms or more). Moving the pointer once per report makes it jump. The
 * smoother spreads each burst's movement over the expected time until the next
 * burst, in small steps sent every RK_SMOOTH_STEP_MS. Movement is never lost.
 *
 * No Flipper headers: unit-tested on the host (flipper/test). Times are in
 * milliseconds and may wrap around.
 */

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Time between USB steps: 125 Hz, like a standard USB mouse. Pointer acceleration
 * (e.g. macOS) works from the movement per report, so shorter steps feel slower.
 */
#define RK_SMOOTH_STEP_MS        8
/** Reports this close together belong to one burst */
#define RK_SMOOTH_BURST_MS       4
/** Bounds for the time a burst is spread over */
#define RK_SMOOTH_WINDOW_MIN_MS  8
#define RK_SMOOTH_WINDOW_MAX_MS  50
/** Gap assumed before any has been measured */
#define RK_SMOOTH_GAP_DEFAULT_MS 30
/** A longer pause starts a new movement and is not measured */
#define RK_SMOOTH_IDLE_MS        100

typedef struct {
    int32_t dx, dy; /* movement not yet sent */
    uint32_t steps_left; /* steps it is spread over; 0 when nothing is pending */
    uint32_t next_step; /* when the next step is due */
    uint32_t last_burst; /* when the last burst started */
    uint32_t last_report; /* when the last report arrived */
    uint32_t gap; /* average time between bursts */
    bool started; /* last_burst and last_report are set */
} RkSmoother;

void rk_smooth_init(RkSmoother* smoother);

/** Add a report's movement, received at `now`. */
void rk_smooth_add(RkSmoother* smoother, int8_t dx, int8_t dy, uint32_t now);

/** True while movement is waiting to be sent. */
bool rk_smooth_pending(const RkSmoother* smoother);

/** Milliseconds until the next step is due: 0 if due now. Only while pending. */
uint32_t rk_smooth_wait_ms(const RkSmoother* smoother, uint32_t now);

/**
 * If a step is due at `now`, take it: set *dx, *dy and return true. Each step
 * fits a USB report (-127..127).
 */
bool rk_smooth_step(RkSmoother* smoother, uint32_t now, int8_t* dx, int8_t* dy);

/**
 * Take pending movement now, regardless of timing, at most one USB report's
 * worth per call. Returns false once nothing is left. Call it in a loop before
 * a button change, so the click happens where the pointer should be.
 */
bool rk_smooth_flush(RkSmoother* smoother, int8_t* dx, int8_t* dy);

#ifdef __cplusplus
}
#endif
