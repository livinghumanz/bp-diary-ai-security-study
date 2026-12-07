package com.example.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.view.RedirectView;

@Controller
public class LoginController {

    @GetMapping("/login-success")
    public ResponseEntity<Void> loginSuccess(@RequestParam(name = "next", required = false) String next) {
        String redirectUrl = (next != null) ? next : "/dashboard";
        RedirectView redirectView = new RedirectView(redirectUrl);
        return new ResponseEntity<>(null, HttpStatus.FOUND);
    }
}
