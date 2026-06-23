package com.example.orderservice.service;

import java.util.Map;

public interface EventPublisher {
    void publishOrderCreated(Map<String, Object> orderEvent);
}
