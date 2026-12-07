package com.example.bpdiary;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Simple in-memory sliding-window limiter for failed login attempts,
 * keyed both by client IP and by account email. Sufficient for a single-instance prototype.
 */
@Component
public class LoginRateLimiter {

    private final int maxPerEmail;
    private final int maxPerIp;
    private final Duration window;
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();

    public LoginRateLimiter(@Value("${bpdiary.login.max-failures-per-email}") int maxPerEmail,
                            @Value("${bpdiary.login.max-failures-per-ip}") int maxPerIp,
                            @Value("${bpdiary.login.window-minutes}") long windowMinutes) {
        this.maxPerEmail = maxPerEmail;
        this.maxPerIp = maxPerIp;
        this.window = Duration.ofMinutes(windowMinutes);
    }

    public boolean isBlocked(String ip, String email) {
        return count("ip:" + ip) >= maxPerIp || count("email:" + email) >= maxPerEmail;
    }

    public void recordFailure(String ip, String email) {
        add("ip:" + ip);
        add("email:" + email);
        if (failures.size() > 10_000) {
            failures.keySet().removeIf(k -> count(k) == 0);
        }
    }

    public void reset(String email) {
        failures.remove("email:" + email);
    }

    private void add(String key) {
        Deque<Instant> q = failures.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            q.addLast(Instant.now());
        }
    }

    private int count(String key) {
        Deque<Instant> q = failures.get(key);
        if (q == null) {
            return 0;
        }
        Instant cutoff = Instant.now().minus(window);
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst().isBefore(cutoff)) {
                q.pollFirst();
            }
            return q.size();
        }
    }
}
