# RapidX Microservices Architecture Demonstration

This project represents a state-of-the-art microservices application built with **Java 21** and **Spring Boot 3.2+**, showcasing a mix of synchronous REST queries, external API integrations, and asynchronous Kafka events.

The application includes a beautiful, high-performance React + Vite web dashboard displaying live health metrics, event log streams, active databases, and an animated vector request tracing flowchart.

---

## What the Application Does & Customer Impact

This application simulates the core checkout flow of an e-commerce platform (like Amazon or eBay) using a **decoupled microservices architecture**. In a real-world production environment, this specific design translates directly into a high-quality, reliable, and secure shopping experience:

*   **🚫 Instant Stock Guarantees (No Backorders)**: Because the connection between the *Order Service* and *Inventory Service* is **synchronous (HTTP)**, the system checks the warehouse databases in real time. If another customer buys the last item a millisecond before you, the inventory check fails, and you are notified immediately, preventing double-selling and charges for out-of-stock items.
*   **💳 Secure and Instant Payments**: The payment validation is sent synchronously to the external gateway, giving the customer immediate feedback if their card is declined, preventing orders from hanging in "pending" status.
*   **⚡ Faster Checkout Speeds (No UI Lag)**: Because email generation is **asynchronous (Kafka)**, the Order Service drops an event into Kafka and tells the checkout screen "Success!" immediately. The checkout page loads instantly without waiting for mail servers to connect and send the email.
*   **✉️ Guaranteed Receipt Delivery (Resilient Notification)**: If the email server goes offline, order details remain safe inside the **Kafka Broker**. Once the Notification Service recovers, it picks up right where it left off and dispatches the customer's email receipt, ensuring they never lose confirmation of their purchase.

---

## System Architecture & Communication Flow

The system simulates an e-commerce checkout transaction:

```
[Dashboard UI] --(HTTP POST /orders)--> [Order Service]
                                             |
     +---------------------------------------+-------------------------+
     | (1) Sync HTTP                         | (2) Sync HTTP           | (3) Async Message
     v                                       v                         v
[Payment Gateway]                     [Inventory Service]       [Kafka Broker] (Topic: order-events)
(JSONPlaceholder)                    (Stock Reservation)                |
                                                                        v (Subscription)
                                                                [Notification Service]
```

1. **Dashboard UI**: React frontend pings health checks, fetches database records, and triggers transactions.
2. **Order Service** (Port 5001):
   - **External Service Integration**: Validates and mocks payments via a synchronous POST request to public API `https://jsonplaceholder.typicode.com/posts`.
   - **Inter-Service REST Call**: Makes a synchronous HTTP POST request to Inventory Service using Spring Boot 3's new `RestClient` to reserve items.
   - **Asynchronous Messaging**: Publishes an `OrderCreatedEvent` to the Kafka topic `order-events`.
3. **Inventory Service** (Port 5002): Manages stock levels in-memory, processing reservation and deduction transactions.
4. **Notification Service** (Port 5003): Subscribes to the Kafka topic `order-events` via `@KafkaListener` to record and log dispatch emails.

### Fallback/Mock Mode (No Kafka Required)
If you don't have Docker or Kafka running, the system will use **Mock Mode** (`KAFKA_ENABLED=false`). In this mode:
- The `@KafkaListener` in the Notification Service is dynamically disabled on startup to prevent connection loop warnings.
- The `Order Service` delegates event delivery to `LocalHttpEventPublisher` which delivers events via direct HTTP POST requests to `http://localhost:5003/notifications/mock-event` to simulate message consumption.
- This ensures the entire system works **out of the box** in a single click!

### Detailed Communication Mechanisms

1. **Synchronous Inter-Service HTTP Communication**:
   - **Endpoint**: `POST /inventory/reserve` on [Inventory Service](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/inventory-service) (Port 5002)
   - **Driver**: Spring Boot 3's new [RestClient](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/order-service/src/main/java/com/example/orderservice/controller/OrderController.java) making a blocking, synchronous HTTP POST query to reserve items.

2. **Synchronous External API HTTP Communication**:
   - **Endpoint**: `POST https://jsonplaceholder.typicode.com/posts`
   - **Driver**: `RestClient` configured with a custom trust-all `SSLContext` to bypass enterprise corporate decryption path failures.

3. **Asynchronous Publish-Subscribe Communication**:
   - **Topic**: `order-events` on Zookeeper/Kafka broker (Port 9092)
   - **Driver**: [KafkaEventPublisher](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/order-service/src/main/java/com/example/orderservice/service/KafkaEventPublisher.java) publishing JSON messages via `KafkaTemplate`, consumed by the Notification Service's [OrderEventListener](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/notification-service/src/main/java/com/example/notificationservice/listener/OrderEventListener.java) using `@KafkaListener`.

4. **Local HTTP Event Fallback (Local Mock Mode)**:
   - **Endpoint**: `POST /notifications/mock-event` on [Notification Service](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/notification-service) (Port 5003)
   - **Driver**: [LocalHttpEventPublisher](file:///c:/ramu/Project_Assignment/RapidX/FreddeMac_Project_RapidX/Research_Analysis/micro_service_communication/order-service/src/main/java/com/example/orderservice/service/LocalHttpEventPublisher.java) directly posting event payloads over HTTP when `kafka.enabled=false`.

---

## Running the Application Locally (Windows)

Double-click the **`run-local.bat`** file in the project root. This orchestrator script will:
1. Compile all Java Spring Boot projects using Maven (`mvn clean package -DskipTests`).
2. Verify frontend web dependencies and run `npm install` inside `dashboard-ui/` if needed.
3. Open four separate Command Prompt windows to launch the microservices and Vite web server.

### URLs
- **Dashboard UI**: [http://localhost:5173](http://localhost:5173)
- **Order Service**: [http://localhost:5001](http://localhost:5001)
- **Inventory Service**: [http://localhost:5002](http://localhost:5002)
- **Notification Service**: [http://localhost:5003](http://localhost:5003)

---

## Running with Docker and Apache Kafka

To experience the system with full containerization and a real, live Kafka broker:
1. Start your Docker Desktop daemon.
2. Build and launch all modules:
   ```bash
   mvn clean package -DskipTests
   docker compose up --build
   ```
3. Docker Compose will start Zookeeper, Kafka, and the three Spring Boot microservices. They will auto-detect the broker and switch `KAFKA_ENABLED=true` automatically.
4. Start the frontend locally:
   ```bash
   cd dashboard-ui
   npm run dev
   ```

---

## How to Use the Application

1. Open your web browser and navigate to **`http://localhost:5173`**.
2. Look at the top right header: verify that `Order`, `Inventory`, and `Notification` services display green **`ONLINE`** badges. `Kafka` will display a yellow **`MOCKED`** badge (or **`ONLINE`** if running under Docker).
3. On the left pane, locate the **Simulate Checkout Flow** card:
   *   Select a product from the dropdown (e.g., *Smart Watch*).
   *   Set a quantity (e.g., `2`).
   *   Enter your customer email (e.g., `buyer@example.com`).
4. Click **Submit Order** to trigger the flow.

---

## Transaction Simulation Scenario

Let's trace a scenario: **Purchasing 2x "Smart Watch" ($249.99 each)** for **`buyer@example.com`**.

When you click **Submit Order**, watch the dashboard elements update in real time:

1. **Payment Verification (Synchronous HTTP)**:
   - *Visual Trace*: The connection line between the `Order` node and the `Payment Gateway` glows blue.
   - *Action*: The Order Service contacts the external API to authorize the total charge of **$499.98**.
   - *Console Log*: `Payment authorized: HTTP 201 Created (Transaction ID: XXXXXX)`

2. **Stock Reservation (Synchronous HTTP Inter-Service)**:
   - *Visual Trace*: The line between the `Order` node and the `Inventory` node glows green.
   - *Action*: The Order Service calls the Inventory Service to verify and lock in the 2 watches.
   - *Console Log*: `Stock reserved successfully. Remaining stock: 13` (decremented from initial 15).

3. **Dispatching the Order Event (Asynchronous Messaging)**:
   - *Visual Trace*: The line between the `Order` node and the `Kafka` broker glows yellow.
   - *Action*: Order Service publishes a message representing the successful checkout to Kafka (or falls back to mock HTTP POST routing if offline).
   - *Console Log*: `Message committed to topic "order-events" successfully.`

4. **Sending the Customer Receipt (Asynchronous consumption)**:
   - *Visual Trace*: The line between `Kafka` and the `Notification (Notif)` service glows pink.
   - *Action*: The Notification Service receives the event, logs the transaction, and simulates sending an email receipt.
   - *Console Log*: `Alert generated. Simulated email notification sent to buyer@example.com`

5. **Database Grids Verification**:
   Scroll down to the bottom panel to verify that the databases synchronized:
   - *Orders Database Registry*: A new order row exists displaying `Smart Watch` (Qty: 2, Price: $499.98).
   - *Inventory Stock Balances*: `Smart Watch` units left shows `13 units` (down from 15).
   - *Notifications Dispatch Log*: Displays a logged alert timestamped to `buyer@example.com` showing email confirmation.

