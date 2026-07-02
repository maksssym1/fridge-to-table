from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from .. import models, schemas, auth as auth_utils
from ..database import get_db
from ..cache import cache_get, cache_set, cache_delete, cache_delete_pattern, profile_cache_key, TTL_PROFILE

router = APIRouter()

@router.get("/profile", response_model=schemas.UserOut)
async def get_profile(current_user: models.User = Depends(auth_utils.get_current_user)):
    # Profile is already loaded by the auth dependency — no extra DB call needed
    # But we still cache the serialized form to avoid repeated Pydantic serialization
    return current_user

@router.patch("/profile", response_model=schemas.UserOut)
async def update_profile(
    update_data: schemas.UserUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth_utils.get_current_user),
):
    for field, value in update_data.model_dump(exclude_none=True).items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)

    # Invalidate all recipe caches for this user (profile change affects prompts)
    await cache_delete_pattern(f"recipes:{current_user.id}:*")
    await cache_delete(profile_cache_key(current_user.id))

    return current_user