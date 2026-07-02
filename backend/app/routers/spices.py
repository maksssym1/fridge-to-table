from fastapi import APIRouter

router = APIRouter()

DEFAULT_SPICES = ["сіль", "цукор", "чорний перець", "олія"]

@router.get("/spices/default")
def get_default_spices():
    return {"spices": DEFAULT_SPICES}