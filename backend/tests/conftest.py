"""Shared fixtures for ExpensePro backend tests."""
import os
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

# Load frontend .env for EXPO_PUBLIC_BACKEND_URL
load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")


@pytest.fixture(scope="session")
def base_url():
    assert BASE_URL, "EXPO_PUBLIC_BACKEND_URL not set"
    return BASE_URL


def _login(email: str) -> dict:
    r = requests.post(f"{BASE_URL}/api/auth/dev-login", json={"email": email}, timeout=15)
    r.raise_for_status()
    return r.json()


@pytest.fixture(scope="session")
def admin_session():
    return _login("admin@demo.com")


@pytest.fixture(scope="session")
def manager_session():
    return _login("manager@demo.com")


@pytest.fixture(scope="session")
def priya_session():
    return _login("priya@demo.com")


@pytest.fixture(scope="session")
def arjun_session():
    return _login("arjun@demo.com")


def bearer(session):
    return {"Authorization": f"Bearer {session['session_token']}"}


@pytest.fixture
def h_admin(admin_session):
    return bearer(admin_session)


@pytest.fixture
def h_manager(manager_session):
    return bearer(manager_session)


@pytest.fixture
def h_priya(priya_session):
    return bearer(priya_session)


@pytest.fixture
def h_arjun(arjun_session):
    return bearer(arjun_session)
