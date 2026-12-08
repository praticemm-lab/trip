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
        },
    )
    assert res.status_code == 403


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
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["user"]["country_code"] == "IN"
    assert reg_data["user"]["totp_enabled"] is False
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

    # 6. Recovery code works for login
    recovery_code = verify_data["recovery_codes"][0]
    rec_login = client.post(
        "/api/v1/2fa/verify-login",
        json={"challenge_token": challenge_token, "code": recovery_code},
    )
    assert rec_login.status_code == 200
    assert rec_login.json()["access_token"]

    # 7. Forgot password -> Reset password -> Login with new password
    fp = client.post("/api/v1/auth/forgot-password", json={"email": "aarav@raahi.in"})
    assert fp.status_code == 200
    dev_token = fp.json().get("dev_reset_token")
    assert dev_token

    rp = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token": dev_token,
            "new_password": "NewPassword@2026",
            "confirm_password": "NewPassword@2026",
        },
    )
    assert rp.status_code == 200

    login_new = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@raahi.in", "password": "NewPassword@2026", "country_code": "IN"},
    )
    assert login_new.status_code == 200
    assert login_new.json()["requires_2fa"] is True
