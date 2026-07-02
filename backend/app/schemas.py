from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import date

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class UserOut(BaseModel):
    id: int
    username: str
    email: str
    appliances: List[str] = []
    allergies: List[str] = []
    avatar_base64: Optional[str] = None
    calorie_goal: Optional[int] = None
    diet_type: Optional[str] = None
    cooking_goal: Optional[str] = None
    favorite_cuisine: List[str] = []
    disliked_ingr: List[str] = []
    always_have: List[str] = []
    recipe_language: str = "uk"
    cooking_skill: str = "medium"
    model_config = {"from_attributes": True}

class UserUpdate(BaseModel):
    appliances: Optional[List[str]] = None
    allergies: Optional[List[str]] = None
    avatar_base64: Optional[str] = None
    calorie_goal: Optional[int] = None
    diet_type: Optional[str] = None
    cooking_goal: Optional[str] = None
    favorite_cuisine: Optional[List[str]] = None
    disliked_ingr: Optional[List[str]] = None
    always_have: Optional[List[str]] = None
    recipe_language: Optional[str] = None
    cooking_skill: Optional[str] = None

class IngredientCreate(BaseModel):
    ingredient_name: str
    quantity: Optional[float] = None
    unit: Optional[str] = None
    expiry_date: Optional[date] = None

class IngredientOut(BaseModel):
    id: int
    ingredient_name: str
    quantity: Optional[float] = None
    unit: Optional[str] = None
    expiry_date: Optional[date] = None
    model_config = {"from_attributes": True}

class IngredientUpdate(BaseModel):
    ingredient_name: Optional[str] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    expiry_date: Optional[date] = None

class KBJUSchema(BaseModel):
    k: float
    b: float
    j: float
    v: float

class RecipeResult(BaseModel):
    name: str
    cooking_time: str
    kbju: KBJUSchema
    steps: List[str]
    image_url: Optional[str] = None

class GenerateRequest(BaseModel):
    ingredients: List[str] = []
    recipe_count: int = 3
    creativity: str = "balanced"   # simple / balanced / creative

class SaveRecipeRequest(BaseModel):
    recipe_name: str
    kbju: KBJUSchema
    steps: List[str]
    cooking_time: str
    image_url: Optional[str] = None
    rating: Optional[int] = None
    notes: Optional[str] = None

class SavedRecipeOut(BaseModel):
    id: int
    recipe_name: str
    kbju: dict
    steps: List[str]
    cooking_time: str
    image_url: Optional[str] = None
    rating: Optional[int] = None
    notes: Optional[str] = None
    model_config = {"from_attributes": True}

class UpdateSavedRecipe(BaseModel):
    rating: Optional[int] = None
    notes: Optional[str] = None