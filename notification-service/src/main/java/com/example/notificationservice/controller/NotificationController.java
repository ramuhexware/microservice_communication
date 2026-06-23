package com.example.notificationservice.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

@RestController
@RequestMapping("/notifications")
@CrossOrigin(origins = "*")
public class NotificationController {

    private final List<NotificationLog> logs = new CopyOnWriteArrayList<>();

    @GetMapping
    public List<NotificationLog> getNotifications() {
        return logs;
    }

    @PostMapping("/mock-event")
    public ResponseEntity<Void> receiveMockEvent(@RequestBody Map<String, Object> event) {
        System.out.println("[MOCK EVENT] Received direct HTTP event: " + event);
        processEvent(event);
        return ResponseEntity.ok().build();
    }

    public void processEvent(Map<String, Object> event) {
        String orderId = (String) event.get("orderId");
        String customerEmail = (String) event.get("customerEmail");
        String item = (String) event.get("item");
        
        // Safely parse integers/doubles from Jackson or HTTP JSON maps
        int quantity = 0;
        if (event.containsKey("quantity")) {
            quantity = ((Number) event.get("quantity")).intValue();
        }
        
        double price = 0.0;
        if (event.containsKey("price")) {
            price = ((Number) event.get("price")).doubleValue();
        }

        NotificationLog log = new NotificationLog(
                UUID.randomUUID().toString(),
                orderId,
                customerEmail,
                item,
                quantity,
                price,
                "SENT (Email notification sent to " + customerEmail + ")",
                LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
        );
        logs.add(log);
        System.out.println("[NOTIFICATION SERVICE] Dispatched simulation email for order " + orderId);
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "UP");
    }

    public record NotificationLog(
            String id,
            String orderId,
            String customerEmail,
            String item,
            int quantity,
            double price,
            String status,
            String timestamp
    ) {}
}
