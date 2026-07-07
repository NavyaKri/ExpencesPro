"""ExpensePro backend — expense reimbursement service."""
from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Optional

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, Header, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
PUSH_KEY = os.environ.get("EMERGENT_PUSH_KEY", "placeholder")
PUSH_BASE_URL = "https://integrations.emergentagent.com"
EMERGENT_AUTH_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("expensepro")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

_push_client = httpx.AsyncClient(
    base_url=PUSH_BASE_URL,
    headers={"X-Push-Key": PUSH_KEY},
    timeout=10.0,
)

app = FastAPI(title="ExpensePro API")
api = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def month_bounds(year: int, month: int) -> tuple[datetime, datetime]:
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    if month == 12:
        end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end = datetime(year, month + 1, 1, tzinfo=timezone.utc)
    return start, end


def clean_doc(d: dict[str, Any] | None) -> dict[str, Any] | None:
    if not d:
        return d
    d.pop("_id", None)
    return d


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class SessionCreateBody(BaseModel):
    session_token: str


class DevLoginBody(BaseModel):
    email: EmailStr


class UserOut(BaseModel):
    user_id: str
    email: EmailStr
    name: str
    picture: Optional[str] = None
    role: str  # employee | manager | admin
    phone: Optional[str] = None
    upi_id: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    manager_id: Optional[str] = None
    manager_name: Optional[str] = None


class UserCreateBody(BaseModel):
    email: EmailStr
    name: str
    role: str = "employee"
    phone: Optional[str] = None
    upi_id: Optional[str] = None
    department_id: Optional[str] = None
    manager_id: Optional[str] = None


class UserUpdateBody(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    phone: Optional[str] = None
    upi_id: Optional[str] = None
    department_id: Optional[str] = None
    manager_id: Optional[str] = None


class DepartmentBody(BaseModel):
    name: str


class ExpenseCreateBody(BaseModel):
    amount: float
    category: str
    description: str = ""
    date: str  # YYYY-MM-DD
    receipt_base64: Optional[str] = None
    receipt_mime: Optional[str] = None


class ExpenseUpdateBody(BaseModel):
    amount: Optional[float] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None
    receipt_base64: Optional[str] = None
    receipt_mime: Optional[str] = None


class ApproveBody(BaseModel):
    remarks: Optional[str] = None


class RejectBody(BaseModel):
    reason: str


class BulkIdsBody(BaseModel):
    expense_ids: list[str]


class PayBody(BaseModel):
    employee_id: str
    month: str  # YYYY-MM
    remarks: Optional[str] = None


class SettingsBody(BaseModel):
    settlement_day: Optional[int] = None
    reminder_days_before: Optional[int] = None
    notify_managers: Optional[bool] = None
    notify_employees: Optional[bool] = None


class RegisterPushBody(BaseModel):
    user_id: str
    platform: str
    device_token: str


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------
async def current_user(authorization: Optional[str] = Header(None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    exp = session.get("expires_at")
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < now_utc():
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def require_role(user: dict, roles: set[str]) -> None:
    if user.get("role") not in roles:
        raise HTTPException(status_code=403, detail="Insufficient permissions")


async def enrich_user(u: dict) -> dict:
    dept_name = None
    manager_name = None
    if u.get("department_id"):
        d = await db.departments.find_one({"department_id": u["department_id"]}, {"_id": 0})
        dept_name = d["name"] if d else None
    if u.get("manager_id"):
        m = await db.users.find_one({"user_id": u["manager_id"]}, {"_id": 0, "name": 1, "user_id": 1})
        manager_name = m["name"] if m else None
    return {**u, "department_name": dept_name, "manager_name": manager_name}


async def audit(user_id: str, action: str, entity_type: str, entity_id: str, details: dict | None = None) -> None:
    await db.audit_logs.insert_one({
        "audit_id": gen_id("aud"),
        "user_id": user_id,
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "details": details or {},
        "created_at": now_utc(),
    })


async def send_push(recipients: list[str], data: dict) -> None:
    if not recipients:
        return
    try:
        payload = {"recipients": recipients[:100], "data": data}
        resp = await _push_client.post("/api/v1/push/trigger", json=payload)
        if resp.status_code >= 400:
            logger.warning("Push relay non-2xx: %s %s", resp.status_code, resp.text[:200])
    except Exception as e:  # never block main flow
        logger.warning("Push send failed (non-blocking): %s", e)


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------
@api.post("/auth/session")
async def create_session(body: SessionCreateBody):
    """Exchange session_token from Emergent OAuth for a persistent app session."""
    async with httpx.AsyncClient(timeout=10.0) as h:
        r = await h.get(EMERGENT_AUTH_SESSION_URL, headers={"X-Session-ID": body.session_token})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session token")
    payload = r.json()
    email = payload["email"].lower()
    name = payload.get("name") or email.split("@")[0]
    picture = payload.get("picture")
    session_token = payload.get("session_token", body.session_token)

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": name, "picture": picture, "last_login": now_utc()}},
        )
    else:
        user_id = gen_id("usr")
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "role": "employee",
            "phone": None,
            "upi_id": None,
            "department_id": None,
            "manager_id": None,
            "created_at": now_utc(),
            "last_login": now_utc(),
        })

    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user_id,
        "expires_at": now_utc() + timedelta(days=7),
        "created_at": now_utc(),
    })
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"session_token": session_token, "user": await enrich_user(user)}


@api.post("/auth/dev-login")
async def dev_login(body: DevLoginBody):
    """Testing shortcut — signs in as one of the seeded demo users."""
    email = body.email.lower()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Demo account not found")
    session_token = f"dev_{uuid.uuid4().hex}"
    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user["user_id"],
        "expires_at": now_utc() + timedelta(days=7),
        "created_at": now_utc(),
    })
    return {"session_token": session_token, "user": await enrich_user(user)}


@api.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(None)):
    user = await current_user(authorization)
    return await enrich_user(user)


@api.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Departments
# ---------------------------------------------------------------------------
@api.get("/departments")
async def list_departments(authorization: Optional[str] = Header(None)):
    await current_user(authorization)
    docs = await db.departments.find({}, {"_id": 0}).sort("name", 1).to_list(1000)
    return docs


@api.post("/departments")
async def create_department(body: DepartmentBody, authorization: Optional[str] = Header(None)):
    user = await current_user(authorization)
    require_role(user, {"admin"})
    dept = {"department_id": gen_id("dpt"), "name": body.name, "created_at": now_utc()}
    await db.departments.insert_one(dept)
    await audit(user["user_id"], "create", "department", dept["department_id"], {"name": body.name})
    return clean_doc(await db.departments.find_one({"department_id": dept["department_id"]}, {"_id": 0}))


@api.put("/departments/{department_id}")
async def update_department(department_id: str, body: DepartmentBody, authorization: Optional[str] = Header(None)):
    user = await current_user(authorization)
    require_role(user, {"admin"})
    res = await db.departments.update_one({"department_id": department_id}, {"$set": {"name": body.name}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Department not found")
    await audit(user["user_id"], "update", "department", department_id, {"name": body.name})
    return clean_doc(await db.departments.find_one({"department_id": department_id}, {"_id": 0}))


@api.delete("/departments/{department_id}")
async def delete_department(department_id: str, authorization: Optional[str] = Header(None)):
    user = await current_user(authorization)
    require_role(user, {"admin"})
    await db.departments.delete_one({"department_id": department_id})
    await audit(user["user_id"], "delete", "department", department_id, {})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
@api.get("/users")
async def list_users(
    role: Optional[str] = None,
    department_id: Optional[str] = None,
    manager_id: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 200,
    authorization: Optional[str] = Header(None),
):
    user = await current_user(authorization)
    q: dict = {}
    if user["role"] == "manager":
        # Manager sees only their own reports
        q["manager_id"] = user["user_id"]
    elif user["role"] == "employee":
        # Employee cannot list others
        return []
    if role:
        q["role"] = role
    if department_id:
        q["department_id"] = department_id
    if manager_id:
        q["manager_id"] = manager_id
    if search:
        q["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"email": {"$regex": search, "$options": "i"}},
        ]
    docs = await db.users.find(q, {"_id": 0}).sort("name", 1).to_list(limit)
    return [await enrich_user(d) for d in docs]


@api.post("/users")
async def create_user(body: UserCreateBody, authorization: Optional[str] = Header(None)):
    user = await current_user(authorization)
    require_role(user, {"admin"})
    email = body.email.lower()
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already exists")
    doc = {
        "user_id": gen_id("usr"),
        "email": email,
        "name": body.name,
        "picture": None,
        "role": body.role,
        "phone": body.phone,
        "upi_id": body.upi_id,
        "department_id": body.department_id,
        "manager_id": body.manager_id,
        "created_at": now_utc(),
    }
    await db.users.insert_one(doc)
    await audit(user["user_id"], "create", "user", doc["user_id"], {"email": email})
    return await enrich_user(clean_doc(doc))


@api.put("/users/{user_id}")
async def update_user(user_id: str, body: UserUpdateBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    # Employees can update only themselves (phone/upi_id/name)
    if actor["role"] != "admin" and actor["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Cannot edit other users")
    updates = {k: v for k, v in body.dict().items() if v is not None}
    if actor["role"] != "admin":
        # non-admin cannot change role, department, manager
        for forbidden in ("role", "department_id", "manager_id"):
            updates.pop(forbidden, None)
    if not updates:
        return await enrich_user(await db.users.find_one({"user_id": user_id}, {"_id": 0}))
    res = await db.users.update_one({"user_id": user_id}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    await audit(actor["user_id"], "update", "user", user_id, updates)
    return await enrich_user(await db.users.find_one({"user_id": user_id}, {"_id": 0}))


@api.delete("/users/{user_id}")
async def delete_user(user_id: str, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"admin"})
    if actor["user_id"] == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    await db.users.delete_one({"user_id": user_id})
    await audit(actor["user_id"], "delete", "user", user_id, {})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------
CATEGORIES = ["Meals", "Travel", "Hotel", "Transport", "Supplies", "Client Meeting", "Other"]


async def _expense_visible_to(actor: dict, exp: dict) -> bool:
    if actor["role"] == "admin":
        return True
    if actor["user_id"] == exp["user_id"]:
        return True
    if actor["role"] == "manager":
        owner = await db.users.find_one({"user_id": exp["user_id"]}, {"_id": 0, "manager_id": 1})
        return bool(owner and owner.get("manager_id") == actor["user_id"])
    return False


async def _serialize_expense(exp: dict) -> dict:
    owner = await db.users.find_one({"user_id": exp["user_id"]}, {"_id": 0, "name": 1, "email": 1, "phone": 1, "upi_id": 1})
    return {
        **exp,
        "employee_name": owner["name"] if owner else "Unknown",
        "employee_email": owner["email"] if owner else "",
        "employee_phone": owner.get("phone") if owner else None,
        "employee_upi": owner.get("upi_id") if owner else None,
    }


@api.get("/expenses/categories")
async def expense_categories():
    return CATEGORIES


@api.post("/expenses")
async def create_expense(body: ExpenseCreateBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    doc = {
        "expense_id": gen_id("exp"),
        "user_id": actor["user_id"],
        "amount": float(body.amount),
        "category": body.category,
        "description": body.description,
        "date": body.date,
        "receipt_base64": body.receipt_base64,
        "receipt_mime": body.receipt_mime,
        "status": "pending",
        "created_at": now_utc(),
        "updated_at": now_utc(),
    }
    await db.expenses.insert_one(doc)
    await audit(actor["user_id"], "create", "expense", doc["expense_id"], {"amount": doc["amount"]})
    # notify manager
    if actor.get("manager_id"):
        await send_push(
            [actor["manager_id"]],
            {"title": "New expense submitted", "message": f"{actor['name']} submitted ₹{doc['amount']:.0f} for {doc['category']}"},
        )
    return clean_doc(await db.expenses.find_one({"expense_id": doc["expense_id"]}, {"_id": 0}))


@api.get("/expenses")
async def list_expenses(
    status: Optional[str] = None,
    category: Optional[str] = None,
    month: Optional[str] = None,  # YYYY-MM
    user_id: Optional[str] = None,
    scope: str = "auto",  # auto | mine | team | all
    limit: int = 200,
    authorization: Optional[str] = Header(None),
):
    actor = await current_user(authorization)
    q: dict = {}

    if scope == "mine" or actor["role"] == "employee":
        q["user_id"] = actor["user_id"]
    elif actor["role"] == "manager":
        team = await db.users.find({"manager_id": actor["user_id"]}, {"_id": 0, "user_id": 1}).to_list(1000)
        team_ids = [t["user_id"] for t in team]
        q["user_id"] = {"$in": team_ids}
        if user_id and user_id in team_ids:
            q["user_id"] = user_id
    else:  # admin
        if user_id:
            q["user_id"] = user_id

    if status:
        q["status"] = status
    if category:
        q["category"] = category
    if month:
        y, m = map(int, month.split("-"))
        # date field is YYYY-MM-DD string; filter via prefix
        q["date"] = {"$regex": f"^{month}-"}

    docs = await db.expenses.find(q, {"_id": 0}).sort("date", -1).to_list(limit)
    return [await _serialize_expense(d) for d in docs]


@api.get("/expenses/{expense_id}")
async def get_expense(expense_id: str, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    exp = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if not await _expense_visible_to(actor, exp):
        raise HTTPException(status_code=403, detail="Forbidden")
    return await _serialize_expense(exp)


@api.put("/expenses/{expense_id}")
async def update_expense(expense_id: str, body: ExpenseUpdateBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    exp = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if exp["user_id"] != actor["user_id"]:
        raise HTTPException(status_code=403, detail="Only owner can edit")
    if exp["status"] != "pending":
        raise HTTPException(status_code=400, detail="Cannot edit approved/rejected/paid expense")
    updates = {k: v for k, v in body.dict().items() if v is not None}
    updates["updated_at"] = now_utc()
    await db.expenses.update_one({"expense_id": expense_id}, {"$set": updates})
    await audit(actor["user_id"], "update", "expense", expense_id, updates)
    return clean_doc(await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0}))


@api.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    exp = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if exp["user_id"] != actor["user_id"] and actor["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only owner or admin can delete")
    if exp["status"] != "pending" and actor["role"] != "admin":
        raise HTTPException(status_code=400, detail="Cannot delete approved/paid expense")
    await db.expenses.delete_one({"expense_id": expense_id})
    await audit(actor["user_id"], "delete", "expense", expense_id, {})
    return {"ok": True}


async def _approve_one(actor: dict, expense_id: str, remarks: str | None = None) -> dict:
    exp = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if not await _expense_visible_to(actor, exp):
        raise HTTPException(status_code=403, detail="Forbidden")
    if exp["status"] != "pending":
        raise HTTPException(status_code=400, detail=f"Cannot approve {exp['status']} expense")
    await db.expenses.update_one(
        {"expense_id": expense_id},
        {"$set": {
            "status": "approved",
            "approved_by": actor["user_id"],
            "approved_by_name": actor["name"],
            "approved_at": now_utc(),
            "approval_remarks": remarks,
            "updated_at": now_utc(),
        }},
    )
    await audit(actor["user_id"], "approve", "expense", expense_id, {"amount": exp["amount"]})
    await send_push(
        [exp["user_id"]],
        {"title": "Expense approved", "message": f"₹{exp['amount']:.0f} for {exp['category']} was approved."},
    )
    return await _serialize_expense(await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0}))


@api.post("/expenses/{expense_id}/approve")
async def approve_expense(expense_id: str, body: ApproveBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    return await _approve_one(actor, expense_id, body.remarks)


@api.post("/expenses/{expense_id}/reject")
async def reject_expense(expense_id: str, body: RejectBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    exp = await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0})
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if not await _expense_visible_to(actor, exp):
        raise HTTPException(status_code=403, detail="Forbidden")
    if exp["status"] != "pending":
        raise HTTPException(status_code=400, detail=f"Cannot reject {exp['status']} expense")
    await db.expenses.update_one(
        {"expense_id": expense_id},
        {"$set": {
            "status": "rejected",
            "rejected_by": actor["user_id"],
            "rejected_by_name": actor["name"],
            "rejected_at": now_utc(),
            "rejection_reason": body.reason,
            "updated_at": now_utc(),
        }},
    )
    await audit(actor["user_id"], "reject", "expense", expense_id, {"reason": body.reason})
    await send_push(
        [exp["user_id"]],
        {"title": "Expense rejected", "message": f"₹{exp['amount']:.0f} for {exp['category']} was rejected. Reason: {body.reason}"},
    )
    return await _serialize_expense(await db.expenses.find_one({"expense_id": expense_id}, {"_id": 0}))


@api.post("/expenses/bulk-approve")
async def bulk_approve(body: BulkIdsBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    results = []
    for eid in body.expense_ids:
        try:
            results.append(await _approve_one(actor, eid))
        except HTTPException as e:
            results.append({"expense_id": eid, "error": e.detail})
    return {"processed": len(results), "results": results}


# ---------------------------------------------------------------------------
# Dashboards
# ---------------------------------------------------------------------------
@api.get("/dashboard/employee")
async def dashboard_employee(authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    today = now_utc()
    prefix = f"{today.year:04d}-{today.month:02d}"
    q = {"user_id": actor["user_id"], "date": {"$regex": f"^{prefix}-"}}
    docs = await db.expenses.find(q, {"_id": 0}).to_list(500)
    totals = {"total": 0.0, "pending": 0.0, "approved": 0.0, "paid": 0.0, "rejected": 0.0, "count": len(docs)}
    for d in docs:
        totals["total"] += d["amount"]
        totals[d["status"]] = totals.get(d["status"], 0.0) + d["amount"]
    recent = await db.expenses.find({"user_id": actor["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(5)
    return {"month": prefix, "totals": totals, "recent": [await _serialize_expense(r) for r in recent]}


@api.get("/dashboard/manager")
async def dashboard_manager(authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    if actor["role"] == "manager":
        team = await db.users.find({"manager_id": actor["user_id"]}, {"_id": 0}).to_list(1000)
    else:
        team = await db.users.find({"role": "employee"}, {"_id": 0}).to_list(1000)
    team_ids = [t["user_id"] for t in team]

    pending_count = await db.expenses.count_documents({"user_id": {"$in": team_ids}, "status": "pending"})
    pending_amt_agg = await db.expenses.aggregate([
        {"$match": {"user_id": {"$in": team_ids}, "status": "pending"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]).to_list(1)
    approved_amt_agg = await db.expenses.aggregate([
        {"$match": {"user_id": {"$in": team_ids}, "status": "approved"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]).to_list(1)
    paid_amt_agg = await db.expenses.aggregate([
        {"$match": {"user_id": {"$in": team_ids}, "status": "paid"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]).to_list(1)

    # Monthly chart — last 6 months
    today = now_utc()
    chart = []
    for i in range(5, -1, -1):
        y = today.year
        m = today.month - i
        while m <= 0:
            m += 12
            y -= 1
        prefix = f"{y:04d}-{m:02d}"
        agg = await db.expenses.aggregate([
            {"$match": {"user_id": {"$in": team_ids}, "date": {"$regex": f"^{prefix}-"}}},
            {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
        ]).to_list(1)
        chart.append({"month": prefix, "total": (agg[0]["total"] if agg else 0.0)})

    return {
        "employees_count": len(team),
        "pending_count": pending_count,
        "pending_amount": pending_amt_agg[0]["total"] if pending_amt_agg else 0.0,
        "approved_amount": approved_amt_agg[0]["total"] if approved_amt_agg else 0.0,
        "paid_amount": paid_amt_agg[0]["total"] if paid_amt_agg else 0.0,
        "chart": chart,
    }


@api.get("/dashboard/admin")
async def dashboard_admin(authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"admin"})
    total_users = await db.users.count_documents({})
    total_managers = await db.users.count_documents({"role": "manager"})
    total_departments = await db.departments.count_documents({})
    total_expenses_agg = await db.expenses.aggregate([
        {"$group": {"_id": None, "total": {"$sum": "$amount"}, "count": {"$sum": 1}}},
    ]).to_list(1)
    total_expenses = total_expenses_agg[0] if total_expenses_agg else {"total": 0.0, "count": 0}

    # Monthly trend, last 6 months
    today = now_utc()
    chart = []
    for i in range(5, -1, -1):
        y = today.year
        m = today.month - i
        while m <= 0:
            m += 12
            y -= 1
        prefix = f"{y:04d}-{m:02d}"
        agg = await db.expenses.aggregate([
            {"$match": {"date": {"$regex": f"^{prefix}-"}}},
            {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
        ]).to_list(1)
        chart.append({"month": prefix, "total": (agg[0]["total"] if agg else 0.0)})

    return {
        "total_users": total_users,
        "total_managers": total_managers,
        "total_departments": total_departments,
        "total_expenses_amount": total_expenses["total"],
        "total_expenses_count": total_expenses["count"],
        "chart": chart,
    }


# ---------------------------------------------------------------------------
# Settlement
# ---------------------------------------------------------------------------
@api.get("/settlement")
async def settlement(month: Optional[str] = None, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    if not month:
        today = now_utc()
        month = f"{today.year:04d}-{today.month:02d}"

    if actor["role"] == "manager":
        team = await db.users.find({"manager_id": actor["user_id"]}, {"_id": 0}).to_list(1000)
    else:
        team = await db.users.find({"role": "employee"}, {"_id": 0}).to_list(1000)

    result = []
    for emp in team:
        approved = await db.expenses.find(
            {"user_id": emp["user_id"], "status": "approved", "date": {"$regex": f"^{month}-"}},
            {"_id": 0},
        ).to_list(500)
        paid = await db.expenses.find(
            {"user_id": emp["user_id"], "status": "paid", "date": {"$regex": f"^{month}-"}},
            {"_id": 0},
        ).to_list(500)
        approved_total = sum(e["amount"] for e in approved)
        paid_total = sum(e["amount"] for e in paid)
        if approved_total == 0 and paid_total == 0:
            continue
        result.append({
            "employee_id": emp["user_id"],
            "employee_name": emp["name"],
            "employee_email": emp["email"],
            "phone": emp.get("phone"),
            "upi_id": emp.get("upi_id"),
            "approved_amount": approved_total,
            "paid_amount": paid_total,
            "expense_count": len(approved) + len(paid),
            "status": "paid" if approved_total == 0 and paid_total > 0 else "pending",
        })
    return {"month": month, "settlements": result}


@api.post("/settlement/pay")
async def settlement_pay(body: PayBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    q = {"user_id": body.employee_id, "status": "approved", "date": {"$regex": f"^{body.month}-"}}
    approved = await db.expenses.find(q, {"_id": 0}).to_list(500)
    if not approved:
        raise HTTPException(status_code=400, detail="No approved expenses to pay for this employee/month")
    update = {
        "$set": {
            "status": "paid",
            "paid_by": actor["user_id"],
            "paid_by_name": actor["name"],
            "paid_at": now_utc(),
            "payment_remarks": body.remarks,
            "updated_at": now_utc(),
        }
    }
    res = await db.expenses.update_many(q, update)
    total_paid = sum(e["amount"] for e in approved)
    await audit(actor["user_id"], "pay", "settlement", f"{body.employee_id}:{body.month}", {"amount": total_paid, "count": res.modified_count})
    await send_push(
        [body.employee_id],
        {"title": "Payment received", "message": f"₹{total_paid:.0f} reimbursement for {body.month} paid."},
    )
    return {"ok": True, "paid_count": res.modified_count, "total_paid": total_paid}


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------
DEFAULT_SETTINGS = {
    "settlement_day": 4,
    "reminder_days_before": 2,
    "notify_managers": True,
    "notify_employees": True,
}


@api.get("/settings")
async def get_settings(authorization: Optional[str] = Header(None)):
    await current_user(authorization)
    doc = await db.settings.find_one({"key": "global"}, {"_id": 0})
    if not doc:
        return DEFAULT_SETTINGS
    return {**DEFAULT_SETTINGS, **doc.get("value", {})}


@api.put("/settings")
async def update_settings(body: SettingsBody, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"admin"})
    updates = {k: v for k, v in body.dict().items() if v is not None}
    doc = await db.settings.find_one({"key": "global"}, {"_id": 0})
    value = (doc.get("value") if doc else {}) or {}
    value.update(updates)
    await db.settings.update_one(
        {"key": "global"},
        {"$set": {"key": "global", "value": value, "updated_at": now_utc(), "updated_by": actor["user_id"]}},
        upsert=True,
    )
    await audit(actor["user_id"], "update", "settings", "global", updates)
    return {**DEFAULT_SETTINGS, **value}


# ---------------------------------------------------------------------------
# Audit logs
# ---------------------------------------------------------------------------
@api.get("/audit-logs")
async def audit_logs(limit: int = 100, authorization: Optional[str] = Header(None)):
    actor = await current_user(authorization)
    require_role(actor, {"admin"})
    docs = await db.audit_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    # enrich actor name
    result = []
    for d in docs:
        u = await db.users.find_one({"user_id": d["user_id"]}, {"_id": 0, "name": 1})
        result.append({**d, "user_name": u["name"] if u else "System"})
    return result


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------
@api.get("/reports/summary")
async def report_summary(
    report_type: str = Query("monthly"),
    month: Optional[str] = None,
    authorization: Optional[str] = Header(None),
):
    actor = await current_user(authorization)
    require_role(actor, {"manager", "admin"})
    if not month:
        today = now_utc()
        month = f"{today.year:04d}-{today.month:02d}"

    q: dict = {"date": {"$regex": f"^{month}-"}}
    if report_type == "pending":
        q["status"] = "pending"
    elif report_type == "paid":
        q["status"] = "paid"

    if actor["role"] == "manager":
        team = await db.users.find({"manager_id": actor["user_id"]}, {"_id": 0, "user_id": 1}).to_list(1000)
        q["user_id"] = {"$in": [t["user_id"] for t in team]}

    docs = await db.expenses.find(q, {"_id": 0}).to_list(2000)
    by_status = {"pending": 0.0, "approved": 0.0, "paid": 0.0, "rejected": 0.0}
    by_category: dict[str, float] = {}
    by_employee: dict[str, dict] = {}
    total = 0.0
    for d in docs:
        by_status[d["status"]] = by_status.get(d["status"], 0.0) + d["amount"]
        by_category[d["category"]] = by_category.get(d["category"], 0.0) + d["amount"]
        emp = by_employee.setdefault(d["user_id"], {"amount": 0.0, "count": 0})
        emp["amount"] += d["amount"]
        emp["count"] += 1
        total += d["amount"]

    # enrich employee names
    employee_rows = []
    for uid, agg in by_employee.items():
        u = await db.users.find_one({"user_id": uid}, {"_id": 0, "name": 1, "email": 1})
        employee_rows.append({"user_id": uid, "name": u["name"] if u else "Unknown", "email": u["email"] if u else "", **agg})
    employee_rows.sort(key=lambda r: r["amount"], reverse=True)

    return {
        "report_type": report_type,
        "month": month,
        "total_amount": total,
        "total_count": len(docs),
        "by_status": by_status,
        "by_category": by_category,
        "employees": employee_rows,
    }


# ---------------------------------------------------------------------------
# Push notifications
# ---------------------------------------------------------------------------
@api.post("/register-push", status_code=201)
async def register_push(body: RegisterPushBody):
    try:
        resp = await _push_client.post("/api/v1/push/users/register", json=body.model_dump())
        if resp.status_code == 401:
            # Placeholder key or unconfigured — return graceful pending status.
            logger.warning("register_push: EMERGENT_PUSH_KEY not configured (401)")
            return {"status": "pending", "note": "push key not configured"}
        if resp.status_code >= 500:
            return {"status": "pending", "note": "push provider unavailable"}
        resp.raise_for_status()
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("register_push failed: %s", e)
        return {"status": "pending", "note": "push key not configured"}
    # persist token
    await db.push_tokens.update_one(
        {"user_id": body.user_id, "platform": body.platform},
        {"$set": {"device_token": body.device_token, "updated_at": now_utc()}},
        upsert=True,
    )
    return {"status": "registered"}


@api.get("/")
async def root():
    return {"service": "ExpensePro", "ok": True}


# ---------------------------------------------------------------------------
# Startup — indexes + seed
# ---------------------------------------------------------------------------
async def seed_demo_data() -> None:
    """Insert demo departments, users, and expenses if empty."""
    if await db.users.count_documents({}) > 0:
        logger.info("Seed skipped — users already exist")
        return

    logger.info("Seeding demo data...")
    depts = [
        {"department_id": gen_id("dpt"), "name": "Engineering", "created_at": now_utc()},
        {"department_id": gen_id("dpt"), "name": "Sales", "created_at": now_utc()},
        {"department_id": gen_id("dpt"), "name": "Marketing", "created_at": now_utc()},
    ]
    await db.departments.insert_many(depts)

    admin = {
        "user_id": gen_id("usr"), "email": "admin@demo.com", "name": "Anita Admin",
        "picture": None, "role": "admin", "phone": "+919999900001", "upi_id": "admin@upi",
        "department_id": None, "manager_id": None, "created_at": now_utc(),
    }
    manager = {
        "user_id": gen_id("usr"), "email": "manager@demo.com", "name": "Rahul Manager",
        "picture": None, "role": "manager", "phone": "+919999900002", "upi_id": "rahul@upi",
        "department_id": depts[0]["department_id"], "manager_id": None, "created_at": now_utc(),
    }
    await db.users.insert_many([admin, manager])
    emp1 = {
        "user_id": gen_id("usr"), "email": "priya@demo.com", "name": "Priya Sharma",
        "picture": None, "role": "employee", "phone": "+919876543210", "upi_id": "priya@upi",
        "department_id": depts[0]["department_id"], "manager_id": manager["user_id"], "created_at": now_utc(),
    }
    emp2 = {
        "user_id": gen_id("usr"), "email": "arjun@demo.com", "name": "Arjun Verma",
        "picture": None, "role": "employee", "phone": "+919876543211", "upi_id": "arjun@upi",
        "department_id": depts[1]["department_id"], "manager_id": manager["user_id"], "created_at": now_utc(),
    }
    await db.users.insert_many([emp1, emp2])

    # Seed some expenses for the current month + previous month
    today = now_utc()
    curr = f"{today.year:04d}-{today.month:02d}"
    prev_month = today.month - 1 if today.month > 1 else 12
    prev_year = today.year if today.month > 1 else today.year - 1
    prev = f"{prev_year:04d}-{prev_month:02d}"

    def mk(uid: str, amt: float, cat: str, desc: str, day: int, status: str, month: str) -> dict:
        d = {
            "expense_id": gen_id("exp"), "user_id": uid, "amount": amt, "category": cat,
            "description": desc, "date": f"{month}-{day:02d}", "receipt_base64": None,
            "receipt_mime": None, "status": status, "created_at": now_utc(), "updated_at": now_utc(),
        }
        if status in ("approved", "paid"):
            d["approved_by"] = manager["user_id"]
            d["approved_by_name"] = manager["name"]
            d["approved_at"] = now_utc()
        if status == "paid":
            d["paid_by"] = manager["user_id"]
            d["paid_by_name"] = manager["name"]
            d["paid_at"] = now_utc()
        return d

    expenses = [
        mk(emp1["user_id"], 850, "Client Meeting", "Lunch with client from Acme Co.", 5, "pending", curr),
        mk(emp1["user_id"], 320, "Transport", "Cab to airport", 8, "approved", curr),
        mk(emp1["user_id"], 1450, "Meals", "Team lunch", 10, "paid", curr),
        mk(emp1["user_id"], 2800, "Hotel", "Chennai trip", 3, "approved", curr),
        mk(emp1["user_id"], 1200, "Travel", "Flight booking", 12, "pending", curr),
        mk(emp2["user_id"], 620, "Transport", "Uber fare", 6, "pending", curr),
        mk(emp2["user_id"], 2450, "Travel", "Bengaluru site visit", 7, "approved", curr),
        mk(emp2["user_id"], 1150, "Meals", "Team dinner", 9, "approved", curr),
        mk(emp2["user_id"], 4200, "Hotel", "Client event stay", 11, "pending", curr),
        # previous month
        mk(emp1["user_id"], 900, "Meals", "Working lunch", 15, "paid", prev),
        mk(emp2["user_id"], 1300, "Supplies", "Office supplies", 20, "paid", prev),
    ]
    await db.expenses.insert_many(expenses)

    # settings
    await db.settings.insert_one({
        "key": "global",
        "value": DEFAULT_SETTINGS,
        "updated_at": now_utc(),
        "updated_by": admin["user_id"],
    })
    logger.info("Seed complete — %d users, %d expenses", await db.users.count_documents({}), len(expenses))


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.expenses.create_index("expense_id", unique=True)
    await db.expenses.create_index([("user_id", 1), ("status", 1)])
    await db.expenses.create_index("date")
    await db.departments.create_index("department_id", unique=True)
    await db.audit_logs.create_index([("created_at", -1)])
    await seed_demo_data()


@app.on_event("shutdown")
async def on_shutdown():
    await _push_client.aclose()
    client.close()


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
