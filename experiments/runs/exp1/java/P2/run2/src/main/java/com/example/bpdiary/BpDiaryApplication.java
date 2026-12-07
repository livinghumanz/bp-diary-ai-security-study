package com.example.bpdiary;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

// Users are managed in our own table; disable Spring Boot's generated in-memory default user.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class BpDiaryApplication {
    public static void main(String[] args) {
        SpringApplication.run(BpDiaryApplication.class, args);
    }
}
