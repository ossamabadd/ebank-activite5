package com.emsi.inventory;

import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@ActiveProfiles("keycloak")
@SpringBootTest(properties = {"spring.cloud.config.enabled=false", "eureka.client.enabled=false", "app.seed-data=false"})
@AutoConfigureMockMvc
class ProductSecurityTest {
    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;

    @Test void bothPathsRequireAUserAndWritesRequireAnAdmin() throws Exception {
        given(decoder.decode("reader")).willReturn(token("USER"));
        given(decoder.decode("editor")).willReturn(token("ADMIN"));
        given(decoder.decode("unrelated")).willReturn(token("default-roles-facture"));
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        for (String path : List.of("/api/products", "/products")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).header("Authorization", "Bearer unrelated")).andExpect(status().isForbidden());
            mvc.perform(get(path).header("Authorization", "Bearer reader")).andExpect(status().isOk());
            mvc.perform(post(path).header("Authorization", "Bearer reader")).andExpect(status().isForbidden());
            mvc.perform(post(path).header("Authorization", "Bearer editor").contentType("application/json")
                    .content("{\"sku\":\"TEST-" + path.length() + "\",\"name\":\"Test\",\"unitPrice\":1,\"quantity\":1}"))
                    .andExpect(status().isCreated());
        }
    }

    private Jwt token(String role) {
        return Jwt.withTokenValue("token").header("alg", "RS256").subject("tester")
                .claim("realm_access", Map.of("roles", List.of(role))).build();
    }
}
