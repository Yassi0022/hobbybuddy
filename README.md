HobbyBuddy is a social platform that helps adults meet through shared interests and a Big Five-based compatibility quiz.

![HobbyBuddy desktop screenshot](desktop_1280.png)

## Features

- Find compatible adults through shared interests and quiz results.
- Use a Big Five-based compatibility quiz to inform matching.
- Connect through direct chat and local events.

## Tech stack

- Frontend: React 19, Vite 8, React Router 7, and CSS Modules
- Backend: Spring Boot 3, Java 21, Spring Security with JWT, and Spring WebSocket (STOMP)
- Database: MySQL 8 (Aiven in the deployed configuration)
- Matching: optional Python/FastAPI service with Java matching as the fallback

## Run locally

### Prerequisites

- Node.js 18 or later
- Java 21 or later
- MySQL 8, running locally or available through Aiven

The repository includes the Maven wrapper, so a separate Maven installation is not required.

### Start the backend

From the repository root, configure the local database and JWT secret in `hobbybuddy-platform/src/main/resources/application-local.properties`. For example:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/hobbybuddy_db?useSSL=false
spring.datasource.username=root
spring.datasource.password=yourpassword
JWT_SECRET=<base64-encoded-32-byte-key>
```

Then start the API:

```bash
cd hobbybuddy-platform
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

The API listens on `http://localhost:8080`; its health check is `GET /api/health`.

### Start the frontend

In a second terminal, run the Vite development server:

```bash
cd frontend_v2
npm install
npm run dev
```

Vite serves the frontend at `http://localhost:5173` and proxies `/api` requests to the backend at `http://localhost:8080`.

## Live demo

[Open the HobbyBuddy live demo](https://hobbybuddy.vercel.app)

## Matching service

The Python/FastAPI matching engine is optional. The Java matcher is the fallback when the Python service is unavailable, so the application does not require Python matching to run. The Python service is configured separately in `render.yaml`; this README does not assume that it is deployed or active.

## License

MIT. See the [LICENSE](LICENSE) file.