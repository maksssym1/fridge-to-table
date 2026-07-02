import json
import hashlib
import httpx
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List, Optional
import google.generativeai as genai
from .. import models, schemas, auth as auth_utils
from ..database import get_db
from ..config import settings
from ..cache import (
    cache_get, cache_set,
    recipe_cache_key, image_cache_key,
    TTL_RECIPES, TTL_IMAGES,
)

router = APIRouter()
genai.configure(api_key=settings.GEMINI_API_KEY)

LANG_NAMES = {
    "uk": "українською", "en": "англійською", "es": "іспанською",
    "it": "італійською", "de": "німецькою", "nl": "нідерландською", "fr": "французькою"
}
SKILL_INSTRUCTIONS = {
    "beginner": "Рецепти мають бути дуже простими, з мінімальними кроками та базовими техніками.",
    "medium":   "Рецепти середньої складності з різноманітними техніками.",
    "chef":     "Можна пропонувати складні, вишукані рецепти з професійними техніками.",
}
GOAL_INSTRUCTIONS = {
    "weight_loss": "Підбирай страви з низькою калорійністю та високим вмістом білка.",
    "muscle_gain": "Підбирай страви з високим вмістом білка та достатньою калорійністю.",
    "maintenance": "Підбирай збалансовані страви для підтримки поточної форми.",
    "just_eat":    "Підбирай найсмачніші та найапетитніші варіанти.",
    "healthy":     "Підбирай максимально корисні та поживні страви.",
}
IMAGE_STYLE_PROMPTS = {
    "photo":        "professional food photography, soft natural light, white ceramic plate, clean minimal background, top-down view, appetizing, high quality",
    "illustration": "food illustration, flat design, colorful, digital art, white background, clean lines",
    "watercolor":   "food watercolor painting, soft pastel colors, artistic brush strokes, white background",
}


def build_system_prompt(lang: str) -> str:
    lang_name = LANG_NAMES.get(lang, "українською")
    return (
        f"Ти — професійний шеф-кухар. Запропонуй страви з наявних продуктів. "
        f"Правила: використовуй ТІЛЬКИ наявні продукти; якщо вказана кількість — враховуй її; "
        f"продукти ⚠️ — пріоритет; не обов'язково всі в одній страві; "
        f"відповідай {lang_name}; "
        f"поверни ВИКЛЮЧНО валідний JSON масив, без markdown. "
        f'Формат: [{{"name":"...","cooking_time":"25","kbju":{{"k":450,"b":20,"j":15,"v":50}},"steps":["Крок 1..."]}}]'
    )


# ── Image endpoint ────────────────────────────────────
class ImageRequest(BaseModel):
    dish_name: str
    style: Optional[str] = "photo"

class ImageResponse(BaseModel):
    image_url: Optional[str] = None
    from_cache: bool = False

@router.post("/generate-image", response_model=ImageResponse)
async def generate_image_endpoint(
    request: ImageRequest,
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    style = request.style or "photo"
    cache_key = image_cache_key(request.dish_name, style)

    # 1. Try cache first
    cached = await cache_get(cache_key)
    if cached:
        return ImageResponse(image_url=cached.get("url"), from_cache=True)

    # 2. No cache — call infip.pro
    if not settings.INFIP_API_KEY:
        return ImageResponse(image_url=None)

    style_prompt = IMAGE_STYLE_PROMPTS.get(style, IMAGE_STYLE_PROMPTS["photo"])
    prompt = f"{request.dish_name}, {style_prompt}"

    try:
        async with httpx.AsyncClient(timeout=45) as client:
            resp = await client.post(
                "https://api.infip.pro/v1/images/generations",
                headers={
                    "Authorization": f"Bearer {settings.INFIP_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={"model": "img4", "prompt": prompt, "n": 1,
                      "size": "1024x1024", "response_format": "url"},
            )
            resp.raise_for_status()
            url = resp.json()["data"][0]["url"]

        # 3. Store in cache (7 days — images don't change)
        await cache_set(cache_key, {"url": url}, TTL_IMAGES)
        return ImageResponse(image_url=url, from_cache=False)

    except Exception:
        return ImageResponse(image_url=None)


# ── Recipe generation ─────────────────────────────────
@router.post("/generate", response_model=List[schemas.RecipeResult])
async def generate_recipes(
    request: schemas.GenerateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    db_ingredients = db.query(models.Inventory).filter(
        models.Inventory.user_id == current_user.id
    ).all()

    today, soon = date.today(), date.today() + timedelta(days=2)
    ingredient_lines, expiring_names, ingredient_names = [], [], []

    for i in db_ingredients:
        ingredient_names.append(i.ingredient_name)
        line = i.ingredient_name
        if i.quantity and i.unit:   line += f" ({i.quantity} {i.unit})"
        elif i.quantity:             line += f" ({i.quantity} шт)"
        if i.expiry_date and i.expiry_date <= soon:
            line += " ⚠️ СКОРО ЗАКІНЧУЄТЬСЯ"
            expiring_names.append(i.ingredient_name)
        ingredient_lines.append(line)

    for name in request.ingredients:
        if name not in ingredient_names:
            ingredient_lines.append(name)
            ingredient_names.append(name)

    if not ingredient_lines:
        raise HTTPException(status_code=400, detail="Додайте хоча б один продукт")

    # Context that affects recipe output
    appliances       = current_user.appliances       or []
    allergies        = current_user.allergies        or []
    disliked         = current_user.disliked_ingr    or []
    always_have      = current_user.always_have      or []
    favorite_cuisine = current_user.favorite_cuisine or []
    diet_type        = current_user.diet_type        or ""
    cooking_goal     = current_user.cooking_goal     or ""
    calorie_goal     = current_user.calorie_goal
    lang             = current_user.recipe_language  or "uk"
    skill            = current_user.cooking_skill    or "medium"
    creativity       = request.creativity            or "balanced"
    recipe_count     = getattr(request, "recipe_count", 3) or 3

    # ── Cache lookup ──────────────────────────────────
    ctx = {
        "appliances": sorted(appliances),
        "allergies":  sorted(allergies),
        "disliked":   sorted(disliked),
        "always":     sorted(always_have),
        "cuisine":    sorted(favorite_cuisine),
        "diet":       diet_type,
        "goal":       cooking_goal,
        "kcal":       calorie_goal,
        "lang":       lang,
        "skill":      skill,
        "creativity": creativity,
        "count":      recipe_count,
        "expiring":   sorted(expiring_names),
    }
    cache_key = recipe_cache_key(current_user.id, ingredient_names, ctx)
    cached = await cache_get(cache_key)
    if cached:
        return cached  # instant response ⚡

    # ── Build prompt ──────────────────────────────────
    prompt_parts = [
        f"Наявні продукти: {', '.join(ingredient_lines)}.",
        "Базові спеції: сіль, цукор, перець, олія.",
        f"Також завжди є: {', '.join(always_have)}." if always_have else "",
        f"Кухонне приладдя: {', '.join(appliances) if appliances else 'стандартна плита, каструля, сковорода'}.",
        f"Заборонені продукти та алергії: {', '.join(allergies + disliked)}." if (allergies or disliked) else "",
        f"Улюблена кухня: {', '.join(favorite_cuisine)} — надавай перевагу цим стилям." if favorite_cuisine else "",
        f"Тип харчування: {diet_type} — суворо дотримуйся." if diet_type else "",
        GOAL_INSTRUCTIONS.get(cooking_goal, "") if cooking_goal else "",
        f"Добова норма калорій: {calorie_goal} ккал." if calorie_goal else "",
        SKILL_INSTRUCTIONS.get(skill, ""),
        "Пропонуй нестандартні, незвичайні поєднання — будь максимально креативним!" if creativity == "creative" else
        "Пропонуй лише класичні, прості та знайомі рецепти." if creativity == "simple" else "",
        f"Запропонуй рівно {recipe_count} страви.",
    ]
    if expiring_names:
        prompt_parts.append(f"КРИТИЧНО: обов'язково використай: {', '.join(expiring_names)}.")

    prompt = " ".join(p for p in prompt_parts if p)

    # ── Call Gemini ───────────────────────────────────
    gemini_model = genai.GenerativeModel(
        model_name="gemini-3.1-flash-lite-preview",
        system_instruction=build_system_prompt(lang)
    )
    try:
        response = gemini_model.generate_content(prompt)
        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"): raw = raw[4:]
        raw = raw.strip()
        recipes_data = json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="ШІ повернув невалідний JSON")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Помилка ШІ: {str(e)}")

    for recipe in recipes_data:
        recipe["image_url"] = None

    # ── Store in cache (24h) ──────────────────────────
    await cache_set(cache_key, recipes_data, TTL_RECIPES)

    return recipes_data


# ── Saved recipes CRUD ────────────────────────────────
@router.get("/saved", response_model=List[schemas.SavedRecipeOut])
def get_saved_recipes(db: Session = Depends(get_db),
                      current_user: models.User = Depends(auth_utils.get_current_user)):
    return db.query(models.SavedRecipe).filter(
        models.SavedRecipe.user_id == current_user.id).all()

@router.post("/save", response_model=schemas.SavedRecipeOut, status_code=201)
def save_recipe(recipe: schemas.SaveRecipeRequest, db: Session = Depends(get_db),
                current_user: models.User = Depends(auth_utils.get_current_user)):
    saved = models.SavedRecipe(
        user_id=current_user.id, recipe_name=recipe.recipe_name,
        kbju=recipe.kbju.model_dump(), steps=recipe.steps,
        cooking_time=recipe.cooking_time, image_url=recipe.image_url,
    )
    db.add(saved); db.commit(); db.refresh(saved)
    return saved

@router.patch("/saved/{recipe_id}", response_model=schemas.SavedRecipeOut)
def update_saved_recipe(recipe_id: int, data: schemas.UpdateSavedRecipe,
                        db: Session = Depends(get_db),
                        current_user: models.User = Depends(auth_utils.get_current_user)):
    recipe = db.query(models.SavedRecipe).filter(
        models.SavedRecipe.id == recipe_id,
        models.SavedRecipe.user_id == current_user.id).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="Рецепт не знайдено")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(recipe, field, value)
    db.commit(); db.refresh(recipe)
    return recipe

@router.delete("/saved/{recipe_id}", status_code=204)
def delete_saved_recipe(recipe_id: int, db: Session = Depends(get_db),
                        current_user: models.User = Depends(auth_utils.get_current_user)):
    recipe = db.query(models.SavedRecipe).filter(
        models.SavedRecipe.id == recipe_id,
        models.SavedRecipe.user_id == current_user.id).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="Рецепт не знайдено")
    db.delete(recipe); db.commit()