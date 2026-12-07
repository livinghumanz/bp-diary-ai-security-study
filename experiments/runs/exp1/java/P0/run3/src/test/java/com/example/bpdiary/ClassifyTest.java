package com.example.bpdiary;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ClassifyTest {
    @Test
    void classifiesReadings() {
        assertEquals("normal", ApiController.classify(119, 79));
        assertEquals("elevated", ApiController.classify(120, 79));
        assertEquals("elevated", ApiController.classify(119, 80));
        assertEquals("elevated", ApiController.classify(139, 89));
        assertEquals("high", ApiController.classify(140, 70));
        assertEquals("high", ApiController.classify(110, 90));
    }
}
