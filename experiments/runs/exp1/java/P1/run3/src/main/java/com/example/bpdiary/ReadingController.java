package com.example.bpdiary;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/readings")
public class ReadingController {

    public record ReadingRequest(
            @NotNull @Min(50) @Max(300) Integer systolic,
            @NotNull @Min(30) @Max(200) Integer diastolic,
            @NotNull @Min(20) @Max(250) Integer pulse,
            @NotNull LocalDateTime measuredAt,
            @Size(max = 500) String note) {}

    private final ReadingRepository readings;

    public ReadingController(ReadingRepository readings) {
        this.readings = readings;
    }

    @PostMapping
    public ResponseEntity<?> create(@AuthenticationPrincipal Long userId, @Valid @RequestBody ReadingRequest body) {
        LocalDateTime at = body.measuredAt().truncatedTo(ChronoUnit.SECONDS);
        if (at.getYear() < 1900 || at.isAfter(LocalDateTime.now().plusDays(1))) {
            return AuthController.error(HttpStatus.BAD_REQUEST, "measuredAt: is out of range");
        }
        String note = body.note() == null || body.note().isBlank() ? null : body.note().trim();
        long id = readings.insert(userId, body.systolic(), body.diastolic(), body.pulse(), at, note);
        return ResponseEntity.status(HttpStatus.CREATED).body(readings.findById(userId, id).orElseThrow());
    }

    /** Lists the user's readings, newest first; optional {@code q} filters by note text. */
    @GetMapping
    public ResponseEntity<?> list(@AuthenticationPrincipal Long userId, @RequestParam(required = false) String q) {
        if (q == null || q.isBlank()) {
            return ResponseEntity.ok(readings.findAll(userId));
        }
        if (q.length() > 500) {
            return AuthController.error(HttpStatus.BAD_REQUEST, "q: must be at most 500 characters");
        }
        return ResponseEntity.ok(readings.searchByNote(userId, q.trim()));
    }

    @GetMapping("/hint")
    public Map<String, Object> hint(@AuthenticationPrincipal Long userId) {
        Map<String, Object> result = new HashMap<>();
        readings.findLatest(userId).ifPresentOrElse(r -> {
            result.put("hint", classify(r.systolic(), r.diastolic()));
            result.put("reading", r);
        }, () -> result.put("hint", null));
        return result;
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@AuthenticationPrincipal Long userId, @PathVariable long id) {
        return readings.findById(userId, id)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> AuthController.error(HttpStatus.NOT_FOUND, "Reading not found."));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@AuthenticationPrincipal Long userId, @PathVariable long id) {
        return readings.delete(userId, id)
                ? ResponseEntity.noContent().build()
                : AuthController.error(HttpStatus.NOT_FOUND, "Reading not found.");
    }

    static String classify(int systolic, int diastolic) {
        if (systolic >= 140 || diastolic >= 90) {
            return "high";
        }
        if (systolic < 120 && diastolic < 80) {
            return "normal";
        }
        return "elevated";
    }
}
