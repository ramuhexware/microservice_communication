package com.example.inventoryservice.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/inventory")
@CrossOrigin(origins = "*")
public class InventoryController {

    private final Map<String, Integer> stock = new ConcurrentHashMap<>();

    public InventoryController() {
        // Pre-populate mock inventory
        stock.put("Premium Laptop", 10);
        stock.put("Smart Watch", 15);
        stock.put("Wireless Earbuds", 30);
    }

    @GetMapping
    public Map<String, Integer> getInventory() {
        return stock;
    }

    @PostMapping("/reserve")
    public ResponseEntity<ReserveResponse> reserveStock(@RequestBody ReserveRequest request) {
        String item = request.item();
        int qty = request.quantity();

        if (item == null || qty <= 0) {
            return ResponseEntity.badRequest().body(new ReserveResponse(false, "Invalid item or quantity", 0));
        }

        if (!stock.containsKey(item)) {
            return ResponseEntity.badRequest().body(new ReserveResponse(false, "Item not found in inventory", 0));
        }

        synchronized (this) {
            int currentStock = stock.get(item);
            if (currentStock < qty) {
                return ResponseEntity.badRequest().body(new ReserveResponse(false, "Insufficient stock", currentStock));
            }

            int newStock = currentStock - qty;
            stock.put(item, newStock);
            return ResponseEntity.ok(new ReserveResponse(true, "Stock reserved successfully", newStock));
        }
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "UP");
    }

    // Java 21 Records for request and response DTOs
    public record ReserveRequest(String item, int quantity) {}
    public record ReserveResponse(boolean success, String message, int remainingStock) {}
}
