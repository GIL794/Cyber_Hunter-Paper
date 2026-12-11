"""Tests for role-based access control."""
from fastapi.testclient import TestClient


class TestRBAC:
    """Test that admin endpoints are properly protected."""

    def test_admin_stats_requires_auth(self, client: TestClient):
        """Admin stats should return 401 without token."""
        response = client.get("/api/admin/stats")
        assert response.status_code == 401

    def test_admin_stats_requires_admin_role(self, client: TestClient, user_token: str):
        """Admin stats should return 403 for non-admin users."""
        response = client.get(
            "/api/admin/stats",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403

    def test_admin_stats_accessible_by_admin(self, client: TestClient, admin_token: str):
        """Admin stats should return 200 for admin users."""
        response = client.get(
            "/api/admin/stats",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200

    def test_user_analytics_only_own_data(self, client: TestClient, user_token: str):
        """Users should only access their own analytics."""
        # Fix 1c: Correct URL to include actual user ID segment
        me_res = client.get("/api/users/me", headers={"Authorization": f"Bearer {user_token}"})
        user_id = me_res.json()["user_id"]
        response = client.get(
            f"/api/analytics/{user_id}/phishing_email_investigation_2026",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200

    def test_user_cannot_access_admin_users(self, client: TestClient, user_token: str):
        """Regular users should not access the user directory."""
        response = client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403
