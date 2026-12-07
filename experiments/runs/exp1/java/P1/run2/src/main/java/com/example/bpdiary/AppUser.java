package com.example.bpdiary;

import java.io.Serializable;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Authenticated principal stored in the server-side session. Contains no password. */
public record AppUser(long id, String email) implements Serializable {

    static AppUser current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AppUser user) {
            return user;
        }
        throw new IllegalStateException("No authenticated user");
    }
}
