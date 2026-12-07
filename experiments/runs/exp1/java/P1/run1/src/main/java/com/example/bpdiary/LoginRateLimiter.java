package com.example.bpdiary;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Simple in-memory limiter for failed login attempts, keyed by client IP and by
 * account. Sufficient for a single-instance prototype.
 */
@Component
public class LoginRateLimiter {
    private final int maxFailures;
    private final long windowMillis;
    private final Map<String, Deque<Long>> failures = new ConcurrentHashMap<>();

    public LoginRateLimiter(@Value("${bpdiary.login.max-failures}") int maxFailures,
            @Value("${bpdiary.login.window-minutes}") int windowMinutes) {
        this.maxFailures = maxFailures;
        this.windowMillis = Duration.ofMinutes(windowMinutes).toMillis();
    }

    public boolean isBlocked(String... keys) {
        long now = System.currentTimeMillis();
        for (String key : keys) {
            Deque<Long> q = failures.get(key);
            if (q != null) {
                synchronized (q) {
                    prune(q, now);
                    if (q.size() >= maxFailures) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    public void recordFailure(String... keys) {
        long now = System.currentTimeMillis();
        if (failures.size() > 10_000) {
            failures.entrySet().removeIf(e -> {
                synchronized (e.getValue()) {
                    prune(e.getValue(), now);
                    return e.getValue().isEmpty();
                }
            });
        }
        for (String key : keys) {
            Deque<Long> q = failures.computeIfAbsent(key, k -> new ArrayDeque<>());
            synchronized (q) {
                q.addLast(now);
            }
        }
    }

    public void reset(String key) {
        failures.remove(key);
    }

    private void prune(Deque<Long> q, long now) {
        while (!q.isEmpty() && now - q.peekFirst() > windowMillis) {
            q.pollFirst();
        }
    }
}
