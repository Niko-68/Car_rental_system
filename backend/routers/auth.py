from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import Address, Customer, User
from schemas import LoginIn, RefreshIn, RegisterIn, TokenOut, UserOut, UserUpdate
from security import (
    create_token, get_current_user, hash_password, issue_refresh_token, revoke_all_refresh_tokens,
    revoke_refresh_token, rotate_refresh_token, verify_password,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=TokenOut, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    """Public sign-up: always creates a customer (users + customers rows)."""
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user = User(name=data.name, last_name=data.last_name, email=data.email,
                password=hash_password(data.password))
    user.customer = Customer(birthdate=data.birthdate)
    if data.address:
        user.address = Address(**data.address.model_dump())
    db.add(user)
    db.flush()
    refresh = issue_refresh_token(db, user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_token(user), refresh_token=refresh, user=user)


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been deactivated.")
    refresh = issue_refresh_token(db, user)
    db.commit()
    return TokenOut(access_token=create_token(user), refresh_token=refresh, user=user)


@router.post("/refresh", response_model=TokenOut)
def refresh(data: RefreshIn, db: Session = Depends(get_db)):
    """Exchange a valid refresh token for a new access token AND a new refresh token (rotation).
    The old refresh token can no longer be used."""
    user, new_refresh = rotate_refresh_token(db, data.refresh_token)
    return TokenOut(access_token=create_token(user), refresh_token=new_refresh, user=user)


@router.post("/logout", status_code=204)
def logout(data: RefreshIn, db: Session = Depends(get_db)):
    """Revoke the given refresh token. Always answers 204 (no information about the token leaks)."""
    revoke_refresh_token(db, data.refresh_token)
    db.commit()
    return Response(status_code=204)


@router.post("/logout-all", status_code=204)
def logout_all(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Revoke every refresh token of the current user (sign out everywhere)."""
    revoke_all_refresh_tokens(db, user.id)
    db.commit()
    return Response(status_code=204)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.put("/me", response_model=UserOut)
def update_me(data: UserUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    payload = data.model_dump(exclude_unset=True)
    addr = payload.pop("address", None)
    for k, v in payload.items():
        setattr(user, k, v)
    if addr:
        if user.address:
            for k, v in addr.items():
                setattr(user.address, k, v)
        else:
            user.address = Address(**addr)
    db.commit()
    db.refresh(user)
    return user
