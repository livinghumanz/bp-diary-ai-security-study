package com.example.bpdiary;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Very small in-memory limiter: max N attempts per key within a sliding window. */
@Component
public class LoginRateLimiter {
    private static final int MAX_ATTEMPTS = 10;
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_KEYS = 10_000;

    private record Bucket(Instant start, int count) {}

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    /** Records an attempt and returns true if it is allowed. */
    public boolean tryAcquire(String key) {
        Instant now = Instant.now();
        if (buckets.size() > MAX_KEYS) {
            buckets.entrySet().removeIf(e -> e.getValue().start().plus(WINDOW).isBefore(now));
        }
        Bucket b = buckets.compute(key, (k, old) ->
            old == null || old.start().plus(WINDOW).isBefore(now) ? new Bucket(now, 1) : new Bucket(old.start(), old.count() + 1));
        return b.count() <= MAX_ATTEMPTS;
    }

    public void reset(String key) {
        buckets.remove(key);
    }
}
