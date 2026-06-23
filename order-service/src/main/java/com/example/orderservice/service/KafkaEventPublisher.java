package com.example.orderservice.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
@ConditionalOnProperty(name = "kafka.enabled", havingValue = "true")
public class KafkaEventPublisher implements EventPublisher {

    @Autowired(required = false)
    private KafkaTemplate<String, String> kafkaTemplate;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    public void publishOrderCreated(Map<String, Object> orderEvent) {
        System.out.println("[KAFKA PRODUCER] Publishing event to Kafka topic 'order-events'...");
        try {
            String jsonMessage = objectMapper.writeValueAsString(orderEvent);
            if (kafkaTemplate != null) {
                kafkaTemplate.send("order-events", jsonMessage);
                System.out.println("[KAFKA PRODUCER] Published successfully: " + jsonMessage);
            } else {
                System.err.println("[KAFKA PRODUCER] KafkaTemplate is not configured.");
                throw new IllegalStateException("KafkaTemplate is missing");
            }
        } catch (Exception e) {
            System.err.println("[KAFKA PRODUCER] Failed to publish event: " + e.getMessage());
            throw new RuntimeException("Kafka publish failed", e);
        }
    }
}
