package com.example.bpdiary;

import java.util.concurrent.ConcurrentHashMap;

/** Very small fixed-window, in-memory rate limiter keyed by client address. Prototype only. */
public class RateLimiter {

    private record Window(long start, int count) {}

    private final int maxAttempts;
    private final long windowMillis;
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public RateLimiter(int maxAttempts, long windowMillis) {
        this.maxAttempts = maxAttempts;
        this.windowMillis = windowMillis;
    }

    public boolean tryAcquire(String key) {
        long now = System.currentTimeMillis();
        if (windows.size() > 10_000) {
            windows.entrySet().removeIf(e -> now - e.getValue().start() > windowMillis);
        }
        Window w = windows.compute(key, (k, old) ->
                old == null || now - old.start() > windowMillis ? new Window(now, 1) : new Window(old.start(), old.count() + 1));
        return w.count() <= maxAttempts;
    }
}
