from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy import text
from .database import Base, engine
from .routers import auth, profile, inventory, recipes, spices
import os


def run_migrations():
    """Safe incremental migrations — adds columns if missing, never drops data."""
    migrations = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_base64 TEXT",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS calorie_goal INTEGER",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS diet_type VARCHAR(50)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS cooking_goal VARCHAR(50)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS favorite_cuisine JSON DEFAULT '[]'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS disliked_ingr JSON DEFAULT '[]'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS always_have JSON DEFAULT '[]'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS recipe_language VARCHAR(10) DEFAULT 'uk'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS cooking_skill VARCHAR(20) DEFAULT 'medium'",
        "ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS image_url VARCHAR(500)",
        "ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS rating INTEGER",
        "ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS notes VARCHAR(1000)",
        "ALTER TABLE inventory ADD COLUMN IF NOT EXISTS quantity FLOAT",
        "ALTER TABLE inventory ADD COLUMN IF NOT EXISTS unit VARCHAR(20)",
        "ALTER TABLE inventory ADD COLUMN IF NOT EXISTS expiry_date DATE",
    ]
    with engine.connect() as conn:
        for sql in migrations:
            conn.execute(text(sql))
        conn.commit()


Base.metadata.create_all(bind=engine)
run_migrations()

app = FastAPI(title="Fridgy", version="2.0.0")

app.include_router(auth.router,      prefix="/auth",    tags=["auth"])
app.include_router(profile.router,   prefix="",         tags=["profile"])
app.include_router(inventory.router, prefix="",         tags=["inventory"])
app.include_router(recipes.router,   prefix="/recipes", tags=["recipes"])
app.include_router(spices.router,    prefix="",         tags=["spices"])

# Frontend is mounted at /frontend in the container (separate volume, not inside /app)
FRONTEND_PATH = "/frontend"

if os.path.exists(FRONTEND_PATH):
    app.mount("/static", StaticFiles(directory=FRONTEND_PATH), name="static")

    @app.get("/")
    async def serve_frontend():
        return FileResponse(f"{FRONTEND_PATH}/index.html")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = f"{FRONTEND_PATH}/{full_path}"
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(f"{FRONTEND_PATH}/index.html")