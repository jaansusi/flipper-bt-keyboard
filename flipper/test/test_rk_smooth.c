#include "../remote_keyboard/rk_smooth.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>

/* Run the smoother from `from` to `to` (exclusive), 1 ms at a time, summing steps. */
static int run(RkSmoother* s, uint32_t from, uint32_t to, int32_t* x, int32_t* y) {
    int steps = 0;
    for(uint32_t t = from; t != to; t++) {
        int8_t dx, dy;
        while(rk_smooth_step(s, t, &dx, &dy)) {
            assert(dx >= -127 && dx <= 127 && dy >= -127 && dy <= 127);
            *x += dx;
            *y += dy;
            steps++;
        }
    }
    return steps;
}

static void test_spreads_one_report(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    rk_smooth_add(&s, 30, -15, 1000);
    assert(rk_smooth_pending(&s));
    assert(rk_smooth_wait_ms(&s, 1000) == 0);

    // First step right away, then one every RK_SMOOTH_STEP_MS
    int8_t dx, dy;
    assert(rk_smooth_step(&s, 1000, &dx, &dy));
    assert(dx > 0 && dx < 30 && dy < 0 && dy > -15);
    assert(!rk_smooth_step(&s, 1000, &dx, &dy));
    assert(rk_smooth_wait_ms(&s, 1001) == RK_SMOOTH_STEP_MS - 1);

    int32_t x = dx, y = dy;
    int steps = 1 + run(&s, 1001, 1000 + RK_SMOOTH_GAP_DEFAULT_MS + 10, &x, &y);
    assert(x == 30 && y == -15);
    assert(steps == RK_SMOOTH_GAP_DEFAULT_MS / RK_SMOOTH_STEP_MS);
    assert(!rk_smooth_pending(&s));
}

static void test_steps_are_even(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    rk_smooth_add(&s, 70, 0, 0);
    int8_t dx, dy;
    int min = 127, max = -127;
    for(uint32_t t = 0; t < 100; t++) {
        while(rk_smooth_step(&s, t, &dx, &dy)) {
            if(dx < min) min = dx;
            if(dx > max) max = dx;
        }
    }
    assert(max - min <= 1);
}

static void test_gap_is_measured(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    int32_t x = 0, y = 0;
    // Bursts of two reports every 60 ms
    for(uint32_t burst = 0; burst < 10; burst++) {
        uint32_t t = 1000 + burst * 60;
        rk_smooth_add(&s, 10, 0, t);
        rk_smooth_add(&s, 10, 0, t + 1);
        run(&s, t, t + 60, &x, &y);
    }
    assert(s.gap >= 55 && s.gap <= 60);
    // Spread over the whole window (capped), not sent at once
    assert(s.steps_left == 0);
    assert(x == 200 && y == 0);

    // A long pause is not measured
    rk_smooth_add(&s, 1, 0, 5000);
    assert(s.gap >= 55 && s.gap <= 60);
}

static void test_burst_keeps_window(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    rk_smooth_add(&s, 40, 0, 0);
    int8_t dx, dy;
    assert(rk_smooth_step(&s, 0, &dx, &dy));
    uint32_t steps = s.steps_left;
    // Same burst: the window is not restarted
    rk_smooth_add(&s, 40, 0, 1);
    assert(s.steps_left == steps);
}

static void test_never_loses_movement(void) {
    srand(1);
    RkSmoother s;
    rk_smooth_init(&s);
    int32_t sent_x = 0, sent_y = 0, got_x = 0, got_y = 0;
    uint32_t t = 0xFFFFF000u; // also crosses the wrap-around
    for(int i = 0; i < 2000; i++) {
        int8_t ax = (int8_t)(rand() % 255 - 127), ay = (int8_t)(rand() % 255 - 127);
        rk_smooth_add(&s, ax, ay, t);
        sent_x += ax;
        sent_y += ay;
        uint32_t next = t + (uint32_t)(rand() % 70);
        run(&s, t, next, &got_x, &got_y);
        t = next;
    }
    run(&s, t, t + 200, &got_x, &got_y);
    assert(got_x == sent_x && got_y == sent_y);
    assert(!rk_smooth_pending(&s));
}

static void test_flush(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    rk_smooth_add(&s, 127, 127, 0);
    rk_smooth_add(&s, 127, -127, 1);
    rk_smooth_add(&s, 127, 0, 2);
    int32_t x = 0, y = 0;
    int8_t dx, dy;
    int calls = 0;
    while(rk_smooth_flush(&s, &dx, &dy)) {
        x += dx;
        y += dy;
        calls++;
    }
    assert(x == 381 && y == 0);
    assert(calls == 3);
    assert(!rk_smooth_pending(&s));
    assert(!rk_smooth_step(&s, 100, &dx, &dy));
}

static void test_zero_move_is_ignored(void) {
    RkSmoother s;
    rk_smooth_init(&s);
    rk_smooth_add(&s, 0, 0, 0);
    assert(!rk_smooth_pending(&s));
    assert(!s.started);
}

int main(void) {
    test_spreads_one_report();
    test_steps_are_even();
    test_gap_is_measured();
    test_burst_keeps_window();
    test_never_loses_movement();
    test_flush();
    test_zero_move_is_ignored();
    printf("rk_smooth: all tests passed\n");
    return 0;
}
