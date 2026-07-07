"""ExpensePro backend integration tests — covers all API surfaces from review request."""
import os
import time
import requests
from datetime import datetime, timezone

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://reimburse-hub-14.preview.emergentagent.com").rstrip("/")


# --- AUTH -------------------------------------------------------------------
class TestAuth:
    def test_dev_login_admin(self, admin_session):
        assert admin_session["user"]["role"] == "admin"
        assert admin_session["user"]["email"] == "admin@demo.com"
        assert "session_token" in admin_session

    def test_dev_login_manager(self, manager_session):
        assert manager_session["user"]["role"] == "manager"

    def test_dev_login_priya(self, priya_session):
        assert priya_session["user"]["role"] == "employee"
        assert priya_session["user"]["email"] == "priya@demo.com"

    def test_dev_login_arjun(self, arjun_session):
        assert arjun_session["user"]["role"] == "employee"

    def test_dev_login_unknown(self):
        r = requests.post(f"{BASE_URL}/api/auth/dev-login", json={"email": "unknown@x.com"})
        assert r.status_code == 404

    def test_auth_me_ok(self, h_priya):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=h_priya)
        assert r.status_code == 200
        assert r.json()["email"] == "priya@demo.com"
        assert r.json().get("manager_name") == "Rahul Manager"

    def test_auth_me_no_token(self):
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401

    def test_auth_me_bad_token(self):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": "Bearer bogus"})
        assert r.status_code == 401


# --- EMPLOYEE FLOW ----------------------------------------------------------
class TestEmployeeFlow:
    def test_dashboard_employee(self, h_priya):
        r = requests.get(f"{BASE_URL}/api/dashboard/employee", headers=h_priya)
        assert r.status_code == 200
        data = r.json()
        assert "totals" in data and "recent" in data
        assert "count" in data["totals"]

    def test_expenses_scope_mine(self, h_priya):
        r = requests.get(f"{BASE_URL}/api/expenses?scope=mine", headers=h_priya)
        assert r.status_code == 200
        exps = r.json()
        assert isinstance(exps, list)
        for e in exps:
            assert "_id" not in e
            assert "employee_name" in e

    def test_create_update_delete_pending(self, h_priya):
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        payload = {"amount": 555.5, "category": "Meals", "description": "TEST_pytest", "date": today}
        r = requests.post(f"{BASE_URL}/api/expenses", json=payload, headers=h_priya)
        assert r.status_code == 200
        exp = r.json()
        eid = exp["expense_id"]
        assert exp["status"] == "pending"
        assert exp["amount"] == 555.5

        # GET verify
        r = requests.get(f"{BASE_URL}/api/expenses/{eid}", headers=h_priya)
        assert r.status_code == 200
        assert r.json()["amount"] == 555.5

        # UPDATE while pending
        r = requests.put(f"{BASE_URL}/api/expenses/{eid}", json={"amount": 777}, headers=h_priya)
        assert r.status_code == 200
        assert r.json()["amount"] == 777

        # DELETE while pending
        r = requests.delete(f"{BASE_URL}/api/expenses/{eid}", headers=h_priya)
        assert r.status_code == 200

        r = requests.get(f"{BASE_URL}/api/expenses/{eid}", headers=h_priya)
        assert r.status_code == 404

    def test_employee_cannot_edit_approved(self, h_priya, h_manager):
        # Create pending, approve via manager, then employee tries to edit → 400
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        r = requests.post(f"{BASE_URL}/api/expenses",
                          json={"amount": 100, "category": "Meals", "description": "TEST_approve", "date": today},
                          headers=h_priya)
        assert r.status_code == 200
        eid = r.json()["expense_id"]
        r2 = requests.post(f"{BASE_URL}/api/expenses/{eid}/approve", json={"remarks": "ok"}, headers=h_manager)
        assert r2.status_code == 200
        r3 = requests.put(f"{BASE_URL}/api/expenses/{eid}", json={"amount": 200}, headers=h_priya)
        assert r3.status_code == 400
        r4 = requests.delete(f"{BASE_URL}/api/expenses/{eid}", headers=h_priya)
        assert r4.status_code == 400


# --- MANAGER FLOW -----------------------------------------------------------
class TestManagerFlow:
    def test_dashboard_manager(self, h_manager):
        r = requests.get(f"{BASE_URL}/api/dashboard/manager", headers=h_manager)
        assert r.status_code == 200
        data = r.json()
        for k in ["employees_count", "pending_count", "pending_amount", "approved_amount", "paid_amount", "chart"]:
            assert k in data
        assert len(data["chart"]) == 6

    def test_expenses_list_team_only(self, h_manager, priya_session, arjun_session):
        r = requests.get(f"{BASE_URL}/api/expenses", headers=h_manager)
        assert r.status_code == 200
        exps = r.json()
        team_ids = {priya_session["user"]["user_id"], arjun_session["user"]["user_id"]}
        for e in exps:
            assert e["user_id"] in team_ids

    def test_approve_reject_flow(self, h_priya, h_manager):
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        # create 2 pending
        e1 = requests.post(f"{BASE_URL}/api/expenses",
                           json={"amount": 111, "category": "Meals", "description": "TEST_ar1", "date": today},
                           headers=h_priya).json()
        e2 = requests.post(f"{BASE_URL}/api/expenses",
                           json={"amount": 222, "category": "Meals", "description": "TEST_ar2", "date": today},
                           headers=h_priya).json()
        # approve first
        r = requests.post(f"{BASE_URL}/api/expenses/{e1['expense_id']}/approve", json={}, headers=h_manager)
        assert r.status_code == 200
        assert r.json()["status"] == "approved"
        # double-approve returns 400
        r2 = requests.post(f"{BASE_URL}/api/expenses/{e1['expense_id']}/approve", json={}, headers=h_manager)
        assert r2.status_code == 400
        # reject second
        r3 = requests.post(f"{BASE_URL}/api/expenses/{e2['expense_id']}/reject",
                           json={"reason": "invalid receipt"}, headers=h_manager)
        assert r3.status_code == 200
        assert r3.json()["status"] == "rejected"
        assert r3.json()["rejection_reason"] == "invalid receipt"

    def test_bulk_approve(self, h_priya, h_manager):
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        ids = []
        for i in range(3):
            r = requests.post(f"{BASE_URL}/api/expenses",
                              json={"amount": 10 + i, "category": "Meals", "description": f"TEST_bulk{i}", "date": today},
                              headers=h_priya)
            ids.append(r.json()["expense_id"])
        r = requests.post(f"{BASE_URL}/api/expenses/bulk-approve",
                          json={"expense_ids": ids}, headers=h_manager)
        assert r.status_code == 200
        j = r.json()
        assert j["processed"] == 3
        assert len(j["results"]) == 3


# --- SETTLEMENT -------------------------------------------------------------
class TestSettlement:
    def test_settlement_list_and_pay(self, h_priya, h_manager, priya_session):
        # Ensure at least one approved expense for priya this month
        today = datetime.now(timezone.utc)
        month = f"{today.year:04d}-{today.month:02d}"
        r = requests.post(f"{BASE_URL}/api/expenses",
                          json={"amount": 999, "category": "Meals", "description": "TEST_settle",
                                "date": today.strftime("%Y-%m-%d")},
                          headers=h_priya)
        eid = r.json()["expense_id"]
        r = requests.post(f"{BASE_URL}/api/expenses/{eid}/approve", json={}, headers=h_manager)
        assert r.status_code == 200

        # GET settlement
        r = requests.get(f"{BASE_URL}/api/settlement?month={month}", headers=h_manager)
        assert r.status_code == 200
        data = r.json()
        assert data["month"] == month
        emps = {s["employee_id"] for s in data["settlements"]}
        assert priya_session["user"]["user_id"] in emps

        # Pay
        r = requests.post(f"{BASE_URL}/api/settlement/pay",
                          json={"employee_id": priya_session["user"]["user_id"], "month": month},
                          headers=h_manager)
        assert r.status_code == 200
        assert r.json()["paid_count"] >= 1

        # Duplicate pay → 400
        r = requests.post(f"{BASE_URL}/api/settlement/pay",
                          json={"employee_id": priya_session["user"]["user_id"], "month": month},
                          headers=h_manager)
        assert r.status_code == 400


# --- ADMIN -----------------------------------------------------------------
class TestAdmin:
    def test_dashboard_admin(self, h_admin):
        r = requests.get(f"{BASE_URL}/api/dashboard/admin", headers=h_admin)
        assert r.status_code == 200
        data = r.json()
        for k in ["total_users", "total_managers", "total_departments",
                  "total_expenses_amount", "total_expenses_count", "chart"]:
            assert k in data

    def test_user_crud_and_self_delete_blocked(self, h_admin, admin_session):
        # Create
        email = f"TEST_pytest_{int(time.time())}@demo.com"
        r = requests.post(f"{BASE_URL}/api/users",
                          json={"email": email, "name": "TEST User", "role": "employee"},
                          headers=h_admin)
        assert r.status_code == 200
        uid = r.json()["user_id"]

        # Update role
        r = requests.put(f"{BASE_URL}/api/users/{uid}", json={"role": "manager"}, headers=h_admin)
        assert r.status_code == 200
        assert r.json()["role"] == "manager"

        # Self-delete → 400
        r = requests.delete(f"{BASE_URL}/api/users/{admin_session['user']['user_id']}", headers=h_admin)
        assert r.status_code == 400

        # Delete other
        r = requests.delete(f"{BASE_URL}/api/users/{uid}", headers=h_admin)
        assert r.status_code == 200

    def test_department_crud(self, h_admin):
        r = requests.post(f"{BASE_URL}/api/departments", json={"name": "TEST_Dept"}, headers=h_admin)
        assert r.status_code == 200
        did = r.json()["department_id"]

        r = requests.get(f"{BASE_URL}/api/departments", headers=h_admin)
        assert r.status_code == 200
        assert any(d["department_id"] == did for d in r.json())

        r = requests.put(f"{BASE_URL}/api/departments/{did}", json={"name": "TEST_Dept2"}, headers=h_admin)
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_Dept2"

        r = requests.delete(f"{BASE_URL}/api/departments/{did}", headers=h_admin)
        assert r.status_code == 200

    def test_settings_get_put(self, h_admin):
        r = requests.get(f"{BASE_URL}/api/settings", headers=h_admin)
        assert r.status_code == 200
        s = r.json()
        assert "settlement_day" in s

        r = requests.put(f"{BASE_URL}/api/settings",
                         json={"settlement_day": 5, "notify_managers": False}, headers=h_admin)
        assert r.status_code == 200
        assert r.json()["settlement_day"] == 5
        assert r.json()["notify_managers"] is False

        # restore
        requests.put(f"{BASE_URL}/api/settings",
                     json={"settlement_day": 4, "notify_managers": True}, headers=h_admin)

    def test_audit_logs(self, h_admin):
        r = requests.get(f"{BASE_URL}/api/audit-logs?limit=20", headers=h_admin)
        assert r.status_code == 200
        docs = r.json()
        assert isinstance(docs, list)
        if docs:
            assert "user_name" in docs[0]
            assert "_id" not in docs[0]


# --- REPORTS ---------------------------------------------------------------
class TestReports:
    def test_reports_summary(self, h_manager):
        today = datetime.now(timezone.utc)
        month = f"{today.year:04d}-{today.month:02d}"
        r = requests.get(f"{BASE_URL}/api/reports/summary?report_type=monthly&month={month}", headers=h_manager)
        assert r.status_code == 200
        d = r.json()
        for k in ["by_status", "by_category", "employees", "total_amount"]:
            assert k in d


# --- ROLE GATING -----------------------------------------------------------
class TestRoleGating:
    def test_employee_list_users_empty(self, h_priya):
        r = requests.get(f"{BASE_URL}/api/users", headers=h_priya)
        assert r.status_code == 200
        assert r.json() == []

    def test_employee_cannot_approve(self, h_priya, h_manager):
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        # arjun creates pending
        r = requests.post(f"{BASE_URL}/api/expenses",
                          json={"amount": 50, "category": "Meals", "description": "TEST_role", "date": today},
                          headers=h_priya)
        eid = r.json()["expense_id"]
        r = requests.post(f"{BASE_URL}/api/expenses/{eid}/approve", json={}, headers=h_priya)
        assert r.status_code == 403
        # cleanup
        requests.delete(f"{BASE_URL}/api/expenses/{eid}", headers=h_priya)

    def test_non_admin_cannot_create_department(self, h_manager):
        r = requests.post(f"{BASE_URL}/api/departments", json={"name": "TEST_Bad"}, headers=h_manager)
        assert r.status_code == 403


# --- PUSH -----------------------------------------------------------------
class TestPush:
    def test_register_push_no_500(self, priya_session):
        r = requests.post(f"{BASE_URL}/api/register-push",
                          json={"user_id": priya_session["user"]["user_id"],
                                "platform": "ios", "device_token": "TEST_token_abc"})
        # Should be 201 OR 200 with pending, but NOT 500
        assert r.status_code in (200, 201), f"got {r.status_code}: {r.text}"


# --- Serialization -----------------------------------------------------------
class TestSerialization:
    def test_no_mongo_id_and_enrichment(self, h_manager):
        r = requests.get(f"{BASE_URL}/api/expenses", headers=h_manager)
        assert r.status_code == 200
        for e in r.json():
            assert "_id" not in e
            assert "employee_name" in e
            assert "employee_phone" in e
            assert "employee_upi" in e
