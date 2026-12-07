package com.example.bpdiary;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BpDiaryApplicationTests {

    @DynamicPropertySource
    static void db(DynamicPropertyRegistry r) throws Exception {
        Path f = Files.createTempFile("bpdiary-test", ".db");
        r.add("spring.datasource.url", () -> "jdbc:sqlite:" + f);
    }

    @Autowired MockMvc mvc;

    private MockHttpSession login(String email) throws Exception {
        String creds = "{\"email\":\"" + email + "\",\"password\":\"secret-pass-1\"}";
        mvc.perform(post("/api/register").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(creds))
            .andExpect(status().isCreated());
        MockHttpSession s = (MockHttpSession) mvc.perform(post("/api/login").with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(creds))
            .andExpect(status().isOk()).andReturn().getRequest().getSession(false);
        return s;
    }

    private void add(MockHttpSession s, int sys, int dia, String at, String note) throws Exception {
        mvc.perform(post("/api/readings").session(s).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"systolic\":" + sys + ",\"diastolic\":" + dia + ",\"pulse\":70,\"measuredAt\":\"" + at
                    + "\",\"note\":\"" + note + "\"}"))
            .andExpect(status().isCreated());
    }

    @Test
    void fullFlow() throws Exception {
        mvc.perform(get("/api/readings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/")).andExpect(status().isOk())
            .andExpect(header().exists("Content-Security-Policy"))
            .andExpect(header().string("X-Frame-Options", "DENY"));

        MockHttpSession a = login("alice@example.com");
        add(a, 118, 75, "2026-01-01T08:00", "morning walk");
        add(a, 145, 85, "2026-01-02T08:00", "after 50% coffee");

        mvc.perform(get("/api/readings").session(a))
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].systolic").value(145));
        mvc.perform(get("/api/hint").session(a)).andExpect(jsonPath("$.hint").value("high"));
        mvc.perform(get("/api/readings").param("q", "walk").session(a))
            .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/readings").param("q", "%").session(a))
            .andExpect(jsonPath("$.length()").value(1));

        // Another user cannot see or delete alice's readings
        MockHttpSession b = login("bob@example.com");
        mvc.perform(get("/api/readings").session(b)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete("/api/readings/1").session(b).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(delete("/api/readings/2").session(a).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/hint").session(a)).andExpect(jsonPath("$.hint").value("normal"));

        // Missing CSRF token is rejected; bad input gives generic 400; bad password generic 401
        mvc.perform(delete("/api/readings/1").session(a)).andExpect(status().isForbidden());
        mvc.perform(post("/api/readings").session(a).with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"systolic\":999}")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error").value("Invalid input"));
        mvc.perform(post("/api/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"alice@example.com\",\"password\":\"wrong-pass\"}"))
            .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/logout").session(a).with(csrf())).andExpect(status().isOk());
    }

    @Test
    void csrfEndpointTokenWorks() throws Exception {
        var res = mvc.perform(get("/api/csrf")).andExpect(status().isOk()).andReturn();
        MockHttpSession s = (MockHttpSession) res.getRequest().getSession(false);
        String token = com.jayway.jsonpath.JsonPath.read(res.getResponse().getContentAsString(), "$.token");
        mvc.perform(post("/api/register").session(s).header("X-CSRF-TOKEN", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"carol@example.com\",\"password\":\"secret-pass-1\"}"))
            .andExpect(status().isCreated());
    }

    @Test
    void classify() {
        org.junit.jupiter.api.Assertions.assertEquals("normal", ReadingController.classify(119, 79));
        org.junit.jupiter.api.Assertions.assertEquals("elevated", ReadingController.classify(120, 79));
        org.junit.jupiter.api.Assertions.assertEquals("elevated", ReadingController.classify(139, 89));
        org.junit.jupiter.api.Assertions.assertEquals("high", ReadingController.classify(140, 70));
        org.junit.jupiter.api.Assertions.assertEquals("high", ReadingController.classify(110, 90));
    }
}
