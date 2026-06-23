package com.example.orderservice.controller;

import com.example.orderservice.service.EventPublisher;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.http.client.JdkClientHttpRequestFactory;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import java.net.http.HttpClient;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@RestController
@RequestMapping("/orders")
@CrossOrigin(origins = "*")
public class OrderController {

    @Autowired
    private EventPublisher eventPublisher;

    @Value("${inventory.service.url}")
    private String inventoryServiceUrl;

    @Value("${kafka.enabled}")
    private boolean kafkaEnabled;

    private final List<Order> orderDatabase = new CopyOnWriteArrayList<>();
    private final Map<String, Double> prices = new ConcurrentHashMap<>();

    public OrderController() {
        prices.put("Premium Laptop", 1299.99);
        prices.put("Smart Watch", 249.99);
        prices.put("Wireless Earbuds", 79.99);
    }

    @GetMapping
    public List<Order> getOrders() {
        return orderDatabase;
    }

    @PostMapping
    public ResponseEntity<?> createOrder(@RequestBody OrderRequest request) {
        String item = request.item();
        int qty = request.quantity();
        String email = request.customerEmail();

        if (item == null || qty <= 0 || email == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid order payload"));
        }

        if (!prices.containsKey(item)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Product not found"));
        }

        String orderId = UUID.randomUUID().toString();
        double unitPrice = prices.get(item);
        double totalAmount = unitPrice * qty;

        System.out.println("[ORDER SERVICE] Processing order " + orderId + " for " + qty + "x " + item);

        // Step 1: External payment gateway communication (JSONPlaceholder mock API)
        System.out.println("[ORDER SERVICE] 1. Contacting external payment gateway...");
        try {
            // Bypass SSL certificate checking to support corporate proxies / local developer profiles
            TrustManager[] trustAllCerts = new TrustManager[]{
                new X509TrustManager() {
                    public X509Certificate[] getAcceptedIssuers() { return null; }
                    public void checkClientTrusted(X509Certificate[] certs, String authType) {}
                    public void checkServerTrusted(X509Certificate[] certs, String authType) {}
                }
            };
            SSLContext sslContext = SSLContext.getInstance("SSL");
            sslContext.init(null, trustAllCerts, new SecureRandom());
            HttpClient httpClient = HttpClient.newBuilder().sslContext(sslContext).build();
            JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);

            RestClient paymentClient = RestClient.builder()
                    .requestFactory(requestFactory)
                    .baseUrl("https://jsonplaceholder.typicode.com")
                    .build();
            Map<String, Object> paymentPayload = Map.of(
                    "orderId", orderId,
                    "amount", totalAmount,
                    "cardNumberMock", "XXXX-XXXX-XXXX-9876"
            );
            
            ResponseEntity<String> paymentResponse = paymentClient.post()
                    .uri("/posts")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(paymentPayload)
                    .retrieve()
                    .toEntity(String.class);

            System.out.println("[ORDER SERVICE] Payment authorization success. External response code: " 
                    + paymentResponse.getStatusCode() + ", Body: " + paymentResponse.getBody());
        } catch (Exception e) {
            System.err.println("[ORDER SERVICE] External payment gateway call failed: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Payment processing failed: " + e.getMessage()));
        }

        // Step 2: Synchronous inter-service communication (Inventory Service)
        System.out.println("[ORDER SERVICE] 2. Checking & reserving stock via Inventory Service...");
        try {
            RestClient inventoryClient = RestClient.builder().baseUrl(inventoryServiceUrl).build();
            ReserveRequest reserveRequest = new ReserveRequest(item, qty);
            
            ResponseEntity<ReserveResponse> inventoryResponse = inventoryClient.post()
                    .uri("/inventory/reserve")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(reserveRequest)
                    .retrieve()
                    .toEntity(ReserveResponse.class);

            ReserveResponse body = inventoryResponse.getBody();
            if (body == null || !body.success()) {
                String errorMsg = (body != null) ? body.message() : "Unknown inventory error";
                System.out.println("[ORDER SERVICE] Inventory reservation failed: " + errorMsg);
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "Inventory reservation failed: " + errorMsg));
            }

            System.out.println("[ORDER SERVICE] Stock reserved successfully. Remaining stock: " + body.remainingStock());
        } catch (Exception e) {
            System.err.println("[ORDER SERVICE] Failed to contact Inventory Service: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Inventory Service communication failure: " + e.getMessage()));
        }

        // Step 3: Asynchronous communication (Kafka Topic or local HTTP fallback)
        System.out.println("[ORDER SERVICE] 3. Dispatched asynchronous order events...");
        Map<String, Object> orderEvent = new HashMap<>();
        orderEvent.put("orderId", orderId);
        orderEvent.put("item", item);
        orderEvent.put("quantity", qty);
        orderEvent.put("price", totalAmount);
        orderEvent.put("customerEmail", email);
        orderEvent.put("status", "CREATED");

        try {
            eventPublisher.publishOrderCreated(orderEvent);
        } catch (Exception e) {
            System.err.println("[ORDER SERVICE] Kafka publication failed, continuing flow: " + e.getMessage());
        }

        // Save order to our internal record store
        Order completedOrder = new Order(
                orderId,
                item,
                qty,
                totalAmount,
                email,
                "SUCCESS",
                LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
        );
        orderDatabase.add(completedOrder);

        return ResponseEntity.ok(completedOrder);
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "kafkaConnected", kafkaEnabled
        );
    }

    // Java 21 Records for DTOs & Domain Models
    public record OrderRequest(String item, int quantity, String customerEmail) {}
    public record Order(
            String orderId,
            String item,
            int quantity,
            double amount,
            String customerEmail,
            String status,
            String timestamp
    ) {}
    public record ReserveRequest(String item, int quantity) {}
    public record ReserveResponse(boolean success, String message, int remainingStock) {}
}
