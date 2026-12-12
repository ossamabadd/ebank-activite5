package com.emsi.gateway;

import com.emsi.security.FactureRoles;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;

@Configuration(proxyBeanMethods = false)
class GatewaySecurity {
    @Bean
    SecurityWebFilterChain gateway(ServerHttpSecurity http, Environment environment) {
        http.csrf(csrf -> csrf.disable()).logout(logout -> logout.disable());
        if (!environment.matchesProfiles("keycloak")) {
            return http.authorizeExchange(auth -> auth.anyExchange().permitAll()).build();
        }
        var converter = new ReactiveJwtAuthenticationConverterAdapter(FactureRoles.converter());
        return http.authorizeExchange(auth -> auth
                        .pathMatchers("/actuator/health").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/**", "/*-service/api/**").hasAnyRole("USER", "ADMIN")
                        .pathMatchers(HttpMethod.POST, "/api/analytics/visits/*").hasAnyRole("USER", "ADMIN")
                        .anyExchange().hasRole("ADMIN"))
                .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt.jwtAuthenticationConverter(converter)))
                .build();
    }
}
