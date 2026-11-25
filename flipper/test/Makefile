CC ?= cc
CFLAGS ?= -std=c11 -Wall -Wextra -Werror -O1 -g -fsanitize=address,undefined

SRC_DIR := ../remote_keyboard

TESTS := test_rk_report test_rk_smooth

test_rk_report: test_rk_report.c $(SRC_DIR)/rk_report.c $(SRC_DIR)/rk_report.h
	$(CC) $(CFLAGS) -o $@ test_rk_report.c $(SRC_DIR)/rk_report.c

test_rk_smooth: test_rk_smooth.c $(SRC_DIR)/rk_smooth.c $(SRC_DIR)/rk_smooth.h
	$(CC) $(CFLAGS) -o $@ test_rk_smooth.c $(SRC_DIR)/rk_smooth.c

.PHONY: test clean
test: $(TESTS)
	./test_rk_report
	./test_rk_smooth

clean:
	rm -f $(TESTS)
