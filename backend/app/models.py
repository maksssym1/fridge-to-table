from sqlalchemy import Column, Integer, String, JSON, ForeignKey, Float, Date, Text
from sqlalchemy.orm import relationship
from .database import Base

class User(Base):
    __tablename__ = "users"
    id                = Column(Integer, primary_key=True, index=True)
    username          = Column(String(50), unique=True, nullable=False, index=True)
    email             = Column(String(100), unique=True, nullable=False, index=True)
    hashed_password   = Column(String(200), nullable=False)
    appliances        = Column(JSON, default=[])
    allergies         = Column(JSON, default=[])
    # Нові поля профілю
    avatar_base64     = Column(Text, nullable=True)
    calorie_goal      = Column(Integer, nullable=True)          # ккал/день
    diet_type         = Column(String(50), nullable=True)       # веган, кето, палео...
    cooking_goal      = Column(String(50), nullable=True)       # схуднення, набір маси...
    favorite_cuisine  = Column(JSON, default=[])                # ["українська", "італійська"]
    disliked_ingr     = Column(JSON, default=[])                # стоп-лист інгредієнтів
    always_have       = Column(JSON, default=[])                # завжди є в запасі
    recipe_language   = Column(String(10), default="uk")        # мова рецептів від ШІ
    cooking_skill     = Column(String(20), default="medium")    # beginner/medium/chef

    inventory     = relationship("Inventory", back_populates="owner", cascade="all, delete")
    saved_recipes = relationship("SavedRecipe", back_populates="owner", cascade="all, delete")


class Inventory(Base):
    __tablename__ = "inventory"
    id              = Column(Integer, primary_key=True, index=True)
    user_id         = Column(Integer, ForeignKey("users.id"), nullable=False)
    ingredient_name = Column(String(100), nullable=False)
    quantity        = Column(Float, nullable=True)
    unit            = Column(String(20), nullable=True)
    expiry_date     = Column(Date, nullable=True)
    owner = relationship("User", back_populates="inventory")


class SavedRecipe(Base):
    __tablename__ = "saved_recipes"
    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=False)
    recipe_name = Column(String(200), nullable=False)
    kbju        = Column(JSON, nullable=False)
    steps       = Column(JSON, nullable=False)
    cooking_time= Column(String(50))
    image_url   = Column(String(500), nullable=True)
    rating      = Column(Integer, nullable=True)
    notes       = Column(String(1000), nullable=True)
    owner = relationship("User", back_populates="saved_recipes")