# Fridgy 🍳 (Fridge-to-Table)

**Fridgy** is a modern AI-powered full-stack web application designed to help users manage their refrigerator inventory and automatically generate personalized recipes using LLM capabilities based on the ingredients they already have.

---

## ✨ Features

- **Smart Fridge Inventory:** Tracks ingredients, quantities, custom units, and expiration dates.
- **AI Recipe Generation:** Integrated with Google Gemini AI to generate tailored cooking instructions based on active inventory.
- **Advanced Profile Personalization:** Users can set daily calorie goals, select diet types (e.g., Vegan, Keto, Vegetarian), choose preferred world cuisines, and define strict allergen or ingredient blacklists.
- **Multi-language UI:** Dynamic interface and recipe generation with built-in multi-language support (including Ukrainian, English, Spanish, Italian, German, Dutch, and French).
- **Embedded SPA Frontend:** Fast, lightweight single-page application built with vanilla JavaScript, served directly by the FastAPI backend.

---

## 🛠 Tech Stack

- **Backend:** Python, FastAPI, SQLAlchemy (ORM), Redis (caching/sessions), PostgreSQL (main database).
- **AI Integration:** Google Generative AI (Gemini API).
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (SPA architecture, i18n localization).
- **DevOps & Tooling:** Docker, Docker Compose, PgAdmin 4.

---

## 📁 Repository Structure

- `backend/` — Server-side architecture, DB models, schema definitions, and API routers (`auth`, `profile`, `inventory`, `recipes`, `spices`).
- `frontend/` — Client-side SPA layout, translation files, styling, and API integration.
- `docker-compose.yml` — Multi-container orchestration setting up PostgreSQL, Redis, PgAdmin, and the application backend seamlessly.

---

## 🚀 How to Run the Project Locally (via Docker)

Using Docker Compose is the recommended way to set up the environment, as it configures all database connections, incremental automatic database migrations, and caching mechanisms out of the box.

### 1. Configure Environment Variables (`.env`)
Create a `.env` file in the **root directory** of the project (next to `docker-compose.yml`). Populate it with your custom values:

```env
POSTGRES_USER=your_db_user
POSTGRES_PASSWORD=your_db_password
POSTGRES_DB=fridge_db

SECRET_KEY=your_jwt_secret_key
GEMINI_API_KEY=your_google_gemini_api_key
INFIP_API_KEY=your_additional_api_key