@echo off
title RapidX Microservices Orchestrator
echo =======================================================
echo     RAPIDX SPRING BOOT MICROSERVICES RUNNER
echo =======================================================
echo.
echo Step 1: Compiling Maven Modules (skip tests)...
call mvn clean package -DskipTests
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Maven compilation failed. Please verify Java 21 and Maven settings.
    pause
    exit /b %ERRORLEVEL%
)
echo [SUCCESS] Microservice JARs compiled.
echo.

echo Step 2: Preparing Dashboard Frontend Dependencies...
if not exist "dashboard-ui\node_modules\" (
    echo [INFO] node_modules not found in dashboard-ui. Installing dependencies...
    cd dashboard-ui
    call npm install
    cd ..
) else (
    echo [INFO] Dashboard dependencies already installed. Skipping.
)
echo.

echo Step 3: Launching Spring Boot Services in separate windows...
echo [INFO] Launching Inventory Service (Port 5002)...
start "Inventory Service [5002]" cmd /k "title Inventory Service [5002] && java -jar inventory-service\target\inventory-service-1.0.0.jar"

echo [INFO] Launching Notification Service (Port 5003)...
start "Notification Service [5003]" cmd /k "title Notification Service [5003] && java -jar notification-service\target\notification-service-1.0.0.jar"

echo [INFO] Launching Order Service (Port 5001)...
start "Order Service [5001]" cmd /k "title Order Service [5001] && java -jar order-service\target\order-service-1.0.0.jar"

echo.
echo Step 4: Launching Dashboard UI...
start "Dashboard UI" cmd /k "title Dashboard UI && cd dashboard-ui && npm run dev"

echo.
echo =======================================================
echo [SUCCESS] All systems initialized!
echo - Dashboard UI is running at http://localhost:5173
echo - Order Service is running at http://localhost:5001
echo - Inventory Service is running at http://localhost:5002
echo - Notification Service is running at http://localhost:5003
echo =======================================================
echo.
echo Press any key to exit this orchestrator console (services will remain running).
pause > nul
