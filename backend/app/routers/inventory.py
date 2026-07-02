from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from .. import models, schemas, auth as auth_utils
from ..database import get_db
from ..cache import cache_delete_pattern

router = APIRouter()

@router.get("/inventory", response_model=List[schemas.IngredientOut])
def get_inventory(db: Session = Depends(get_db),
                  current_user: models.User = Depends(auth_utils.get_current_user)):
    return db.query(models.Inventory).filter(
        models.Inventory.user_id == current_user.id).all()

@router.post("/inventory", response_model=schemas.IngredientOut, status_code=201)
async def add_ingredient(
    ingredient: schemas.IngredientCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    item = models.Inventory(
        user_id=current_user.id,
        ingredient_name=ingredient.ingredient_name,
        quantity=ingredient.quantity,
        unit=ingredient.unit,
        expiry_date=ingredient.expiry_date,
    )
    db.add(item); db.commit(); db.refresh(item)
    # New ingredient → old recipe caches no longer valid
    await cache_delete_pattern(f"recipes:{current_user.id}:*")
    return item

@router.patch("/inventory/{item_id}", response_model=schemas.IngredientOut)
async def update_ingredient(
    item_id: int, data: schemas.IngredientUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    item = db.query(models.Inventory).filter(
        models.Inventory.id == item_id,
        models.Inventory.user_id == current_user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Продукт не знайдено")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(item, field, value)
    db.commit(); db.refresh(item)
    await cache_delete_pattern(f"recipes:{current_user.id}:*")
    return item

@router.delete("/inventory/{item_id}", status_code=204)
async def delete_ingredient(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    item = db.query(models.Inventory).filter(
        models.Inventory.id == item_id,
        models.Inventory.user_id == current_user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Продукт не знайдено")
    db.delete(item); db.commit()
    await cache_delete_pattern(f"recipes:{current_user.id}:*")