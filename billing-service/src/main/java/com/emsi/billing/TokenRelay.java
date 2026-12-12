package com.emsi.billing;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
@Profile("keycloak")
class TokenRelay implements RequestInterceptor {
    @Override
    public void apply(RequestTemplate request) {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken auth) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer " + auth.getToken().getTokenValue());
        }
    }
}
