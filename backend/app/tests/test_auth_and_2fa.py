import os
import pyotp
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_raahi.db"

from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


def setup_module(_module):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def teardown_module(_module):
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("test_raahi.db"):
        os.remove("test_raahi.db")


client = TestClient(app)


def test_india_only_eligibility_enforced():
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test Traveller",
            "email": "foreign@example.com",
            "password": "StrongPassword123",
            "confirm_password": "StrongPassword123",
            "country_code": "US",
            "date_of_birth": "1998-05-10",
            "accepted_privacy_policy": True,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    assert res.status_code == 403


def test_age_eligibility_and_privacy_policy_enforced():
    # Under-18 rejected
    minor = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Young Traveller",
            "email": "minor@raahi.in",
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
            "date_of_birth": "2015-06-01",
            "accepted_privacy_policy": True,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    assert minor.status_code == 403
    assert "18 years old" in minor.json()["detail"]

    # Future DOB rejected
    future = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Future Traveller",
            "email": "future@raahi.in",
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
            "date_of_birth": "2099-01-01",
            "accepted_privacy_policy": True,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    assert future.status_code == 400

    # Unaccepted privacy policy rejected
    no_policy = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Policy Skipper",
            "email": "nopolicy@raahi.in",
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
            "date_of_birth": "1998-05-10",
            "accepted_privacy_policy": False,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    assert no_policy.status_code == 400


def test_full_registration_totp_setup_and_mandatory_2fa_login():
    # 1. Register user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Aarav Sharma",
            "email": "aarav@raahi.in",
            "password": "Password@2026",
            "confirm_password": "Password@2026",
            "country_code": "IN",
            "date_of_birth": "1997-08-15",
            "accepted_privacy_policy": True,
            "privacy_policy_version": "2026-12-v1",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["user"]["country_code"] == "IN"
    assert reg_data["user"]["totp_enabled"] is False
    assert reg_data["user"]["privacy_policy_version"] == "2026-12-v1"
    assert reg_data["user"]["privacy_policy_accepted_at"] is not None
    setup_token = reg_data["setup_token"]

    # 2. Initialize Google Authenticator setup
    setup = client.post(f"/api/v1/2fa/setup?setup_token={setup_token}")
    assert setup.status_code == 200
    setup_data = setup.json()
    secret = setup_data["secret"]
    assert setup_data["qr_code_data_url"].startswith("data:image/png;base64,")

    # 3. Invalid code does NOT activate 2FA
    bad_verify = client.post(
        "/api/v1/2fa/verify-setup",
        json={"code": "000000", "setup_token": setup_token},
    )
    assert bad_verify.status_code == 401

    # 4. Valid TOTP activates 2FA and returns recovery codes + access token
    totp = pyotp.TOTP(secret)
    valid_code = totp.now()
    good_verify = client.post(
        "/api/v1/2fa/verify-setup",
        json={"code": valid_code, "setup_token": setup_token},
    )
    assert good_verify.status_code == 200
    verify_data = good_verify.json()
    assert verify_data["totp_enabled"] is True
    assert len(verify_data["recovery_codes"]) == 8
    assert verify_data["access_token"]

    # 5. Replay of same TOTP code is rejected
    login1 = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@raahi.in", "password": "Password@2026", "country_code": "IN"},
    )
    assert login1.status_code == 200
    login_data = login1.json()
    assert login_data["requires_2fa"] is True
    assert login_data["access_token"] is None
    challenge_token = login_data["challenge_token"]

    replay = client.post(
        "/api/v1/2fa/verify-login",
        json={"challenge_token": challenge_token, "code": valid_code},
    )
    assert replay.status_code == 401

    # 6. Recovery code works once for login, and cannot be reused
    recovery_code = verify_data["recovery_codes"][0]
    rec_login = client.post(
        "/api/v1/2fa/verify-login",
        json={"challenge_token": challenge_token, "code": recovery_code},
    )
    assert rec_login.status_code == 200
    assert rec_login.json()["access_token"]

    reuse = client.post(
        "/api/v1/2fa/verify-login",
        json={"challenge_token": challenge_token, "code": recovery_code},
    )
    assert reuse.status_code == 401

    # 7. Rate limiter locks out after 5 failed attempts
    for _ in range(4):
        bad = client.post(
            "/api/v1/2fa/verify-login",
            json={"challenge_token": challenge_token, "code": "000000"},
        )
        assert bad.status_code == 401

    locked = client.post(
        "/api/v1/2fa/verify-login",
        json={"challenge_token": challenge_token, "code": "000000"},
    )
    assert locked.status_code == 429

    # 8. Session ping, logout revocation, and 20-minute inactivity expiration
    from datetime import datetime, timedelta, timezone
    from app.database.session import SessionLocal
    from app.models.models import UserSession

    tok = rec_login.json()["access_token"]
    auth_hdr = {"Authorization": f"Bearer {tok}"}
    assert client.post("/api/v1/auth/ping", headers=auth_hdr).status_code == 200

    # Simulate 21 minutes of inactivity -> rejected with 401
    db = SessionLocal()
    try:
        sess = db.query(UserSession).order_by(UserSession.id.desc()).first()
        assert sess is not None
        sess.last_activity_at = datetime.now(timezone.utc) - timedelta(minutes=21)
        db.add(sess)
        db.commit()
    finally:
        db.close()

    expired_res = client.get("/api/v1/auth/me", headers=auth_hdr)
    assert expired_res.status_code == 401


def test_corrupt_totp_secret_returns_409_without_disabling_2fa():
    from app.database.session import SessionLocal
    from app.models.models import User

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "aarav@raahi.in").first()
        assert user is not None
        assert user.totp_enabled is True
        original_secret = user.totp_secret_encrypted
        user.totp_secret_encrypted = "corrupted-non-fernet-token"
        db.add(user)
        db.commit()
    finally:
        db.close()

    res = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@raahi.in", "password": "Password@2026", "country_code": "IN"},
    )
    assert res.status_code == 409
    assert "Two-factor key problem" in res.json()["detail"]
    assert res.json().get("setup_token") is None

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "aarav@raahi.in").first()
        assert user is not None
        assert user.totp_enabled is True
        assert user.totp_secret_encrypted == "corrupted-non-fernet-token"
        user.totp_secret_encrypted = original_secret
        db.add(user)
        db.commit()
    finally:
        db.close()


def test_login_rate_limiting_and_contact_throttle():
    from app.core.rate_limit import login_rate_limiter

    login_rate_limiter.reset("aarav@raahi.in:testclient")
    for _ in range(5):
        res = client.post(
            "/api/v1/auth/login",
            json={"email": "aarav@raahi.in", "password": "WrongPassword!", "country_code": "IN"},
        )
        assert res.status_code == 401

    locked_wrong = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@raahi.in", "password": "WrongPassword!", "country_code": "IN"},
    )
    assert locked_wrong.status_code == 429

    # Even with the correct password, user remains locked out until expiry
    locked_right = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@raahi.in", "password": "Password@2026", "country_code": "IN"},
    )
    assert locked_right.status_code == 429

    login_rate_limiter.reset("aarav@raahi.in:testclient")


def test_password_change_revokes_other_sessions():
    from app.core.security import decrypt_totp_secret, issue_access_session
    from app.database.session import SessionLocal
    from app.models.models import User

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "aarav@raahi.in").first()
        assert user is not None
        assert user.totp_secret_encrypted is not None
        decrypt_totp_secret(user.totp_secret_encrypted)
        token_a = issue_access_session(db, user.id, user.email)
        token_b = issue_access_session(db, user.id, user.email)
    finally:
        db.close()

    hdr_a = {"Authorization": f"Bearer {token_a}"}
    hdr_b = {"Authorization": f"Bearer {token_b}"}
    assert client.get("/api/v1/auth/me", headers=hdr_a).status_code == 200
    assert client.get("/api/v1/auth/me", headers=hdr_b).status_code == 200

    pw_res = client.post(
        "/api/v1/users/change-password",
        json={"current_password": "Password@2026", "new_password": "NewPassword@2026"},
        headers=hdr_a,
    )
    assert pw_res.status_code == 200

    # Session B is now revoked (401 + X-Session-Invalid: 1), Session A still works (200)
    revoked_res = client.get("/api/v1/auth/me", headers=hdr_b)
    assert revoked_res.status_code == 401
    assert revoked_res.headers.get("X-Session-Invalid") == "1"
    assert client.get("/api/v1/auth/me", headers=hdr_a).status_code == 200

    # Restore original password for any subsequent tests
    restore = client.post(
        "/api/v1/users/change-password",
        json={"current_password": "NewPassword@2026", "new_password": "Password@2026"},
        headers=hdr_a,
    )
    assert restore.status_code == 200


def test_migration_datetime_type_by_dialect():
    from app.main import _datetime_column_type

    assert _datetime_column_type("postgresql") == "TIMESTAMP WITH TIME ZONE"
    assert _datetime_column_type("sqlite") == "DATETIME"
