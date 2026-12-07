package com.example.bpdiary;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Validated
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
    public ResponseEntity<ReadingRepository.Reading> add(@Valid @RequestBody ReadingRequest req) {
        if (req.measuredAt().getYear() < 1900 || req.measuredAt().getYear() > 2100) {
            throw new ApiExceptionHandler.BadInput("measuredAt", "must be between years 1900 and 2100");
        }
        String note = req.note() == null || req.note().isBlank() ? null : req.note().strip();
        var saved = readings.insert(AppUser.current().id(), req.systolic(), req.diastolic(), req.pulse(),
                req.measuredAt(), note);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    /** Lists the current user's readings, newest first; optional q filters by note text. */
    @GetMapping
    public List<ReadingRepository.Reading> list(@RequestParam(required = false) @Size(max = 500) String q) {
        return readings.list(AppUser.current().id(), q == null ? null : q.strip());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ReadingRepository.Reading> get(@PathVariable long id) {
        return readings.find(AppUser.current().id(), id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        // 404 for both "does not exist" and "belongs to someone else" to avoid leaking existence.
        return readings.delete(AppUser.current().id(), id)
                ? ResponseEntity.noContent().build()
                : ResponseEntity.notFound().build();
    }

    /** One-line hint based on the most recent reading. */
    @GetMapping("/hint")
    public Map<String, Object> hint() {
        Map<String, Object> result = new HashMap<>();
        readings.latest(AppUser.current().id()).ifPresentOrElse(r -> {
            result.put("category", classify(r.systolic(), r.diastolic()));
            result.put("reading", r);
        }, () -> result.put("category", null));
        return result;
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
