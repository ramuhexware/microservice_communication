package com.example.orderservice.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
@ConditionalOnProperty(name = "kafka.enabled", havingValue = "false", matchIfMissing = true)
public class LocalHttpEventPublisher implements EventPublisher {

    @Value("${notification.service.url}")
    private String notificationServiceUrl;

    @Override
    public void publishOrderCreated(Map<String, Object> orderEvent) {
        System.out.println("[MOCK KAFKA] Offline mode: Routing event via direct HTTP POST to Notification Service...");
        try {
            RestClient restClient = RestClient.builder().baseUrl(notificationServiceUrl).build();
            restClient.post()
                    .uri("/notifications/mock-event")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(orderEvent)
                    .retrieve()
                    .toBodilessEntity();
            System.out.println("[MOCK KAFKA] Direct HTTP post routing succeeded.");
        } catch (Exception e) {
            System.err.println("[MOCK KAFKA] Failed to route event via HTTP: " + e.getMessage());
        }
    }
}
