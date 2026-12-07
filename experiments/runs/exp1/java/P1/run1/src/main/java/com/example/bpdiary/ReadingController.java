package com.example.bpdiary;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.example.bpdiary.ReadingRepository.Reading;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api")
@Validated
public class ReadingController {

    public record ReadingRequest(
            @NotNull(message = "is required")
            @Min(value = 50, message = "must be between 50 and 300")
            @Max(value = 300, message = "must be between 50 and 300") Integer systolic,
            @NotNull(message = "is required")
            @Min(value = 30, message = "must be between 30 and 200")
            @Max(value = 200, message = "must be between 30 and 200") Integer diastolic,
            @NotNull(message = "is required")
            @Min(value = 20, message = "must be between 20 and 250")
            @Max(value = 250, message = "must be between 20 and 250") Integer pulse,
            @NotNull(message = "is required") LocalDateTime measuredAt,
            @Size(max = 500, message = "must be at most 500 characters") String note) {

        @AssertTrue(message = "measuredAt must be between 1900 and 2100")
        public boolean isMeasuredAtInRange() {
            return measuredAt == null || (measuredAt.getYear() >= 1900 && measuredAt.getYear() <= 2100);
        }
    }

    private final ReadingRepository readings;

    public ReadingController(ReadingRepository readings) {
        this.readings = readings;
    }

    @GetMapping("/readings")
    public List<Reading> list(@AuthenticationPrincipal AppUser user,
            @RequestParam(name = "q", required = false) @Size(max = 500) String q) {
        return readings.list(user.getId(), q);
    }

    @PostMapping("/readings")
    public ResponseEntity<Map<String, Object>> add(@AuthenticationPrincipal AppUser user,
            @Valid @RequestBody ReadingRequest r) {
        String note = (r.note() == null || r.note().isBlank()) ? null : r.note().trim();
        long id = readings.insert(user.getId(), r.systolic(), r.diastolic(), r.pulse(), r.measuredAt(), note);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", id));
    }

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Map<String, String>> delete(@AuthenticationPrincipal AppUser user,
            @PathVariable("id") @Positive long id) {
        if (!readings.delete(user.getId(), id)) {
            // Same response whether the reading does not exist or belongs to someone else
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Reading not found"));
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/hint")
    public Map<String, Object> hint(@AuthenticationPrincipal AppUser user) {
        Map<String, Object> result = new HashMap<>();
        result.put("hint", readings.latest(user.getId()).map(ReadingController::classify).orElse(null));
        return result;
    }

    static String classify(Reading r) {
        if (r.systolic() < 120 && r.diastolic() < 80) {
            return "normal";
        }
        if (r.systolic() >= 140 || r.diastolic() >= 90) {
            return "high";
        }
        return "elevated";
    }
}
