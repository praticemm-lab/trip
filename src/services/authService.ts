import { apiRequest } from '@/api/client';
import {
  AuthSession,
  TwoFactorSetupResponse,
  TwoFactorVerifyResponse,
  User,
} from '@/types';

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  country_code?: string;
}

export interface RegisterResult {
  user: User;
  setup_token: string;
  message: string;
}

export interface LoginResult {
  requires_2fa: boolean;
  challenge_token?: string | null;
  access_token?: string | null;
  user?: User | null;
  message: string;
}

export const authService = {
  register(payload: RegisterPayload): Promise<RegisterResult> {
    return apiRequest<RegisterResult>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, country_code: payload.country_code || 'IN' }),
      },
      false
    );
  },

  login(email: string, password: string): Promise<LoginResult> {
    return apiRequest<LoginResult>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password, country_code: 'IN' }),
      },
      false
    );
  },

  getGoogleConfig(): Promise<{ enabled: boolean; client_id: string | null }> {
    return apiRequest('/auth/google-config', { method: 'GET' }, false);
  },

  googleLogin(idToken: string): Promise<LoginResult> {
    return apiRequest<LoginResult>(
      '/auth/google',
      {
        method: 'POST',
        body: JSON.stringify({ id_token: idToken, country_code: 'IN' }),
      },
      false
    );
  },

  me(): Promise<User> {
    return apiRequest<User>('/auth/me');
  },

  init2faSetup(setupToken?: string | null): Promise<TwoFactorSetupResponse> {
    const query = setupToken ? `?setup_token=${encodeURIComponent(setupToken)}` : '';
    return apiRequest<TwoFactorSetupResponse>(`/2fa/setup${query}`, { method: 'POST' }, !setupToken);
  },

  verify2faSetup(
    code: string,
    setupToken?: string | null
  ): Promise<TwoFactorVerifyResponse & { access_token?: string; user?: User }> {
    return apiRequest(
      '/2fa/verify-setup',
      {
        method: 'POST',
        body: JSON.stringify({ code, setup_token: setupToken || undefined }),
      },
      !setupToken
    );
  },

  verify2faLogin(challengeToken: string, code: string): Promise<AuthSession> {
    return apiRequest<AuthSession>(
      '/2fa/verify-login',
      {
        method: 'POST',
        body: JSON.stringify({ challenge_token: challengeToken, code }),
      },
      false
    );
  },

  get2faStatus(): Promise<{ totp_enabled: boolean; recovery_codes_remaining: number }> {
    return apiRequest('/2fa/status');
  },

  disable2fa(password: string, code: string): Promise<{ totp_enabled: boolean; message: string }> {
    return apiRequest('/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({ password, code }),
    });
  },

  reset2fa(password: string): Promise<TwoFactorSetupResponse> {
    return apiRequest('/2fa/reset', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  regenerateRecoveryCodes(password: string): Promise<{ recovery_codes: string[] }> {
    return apiRequest('/2fa/recovery-codes/regenerate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  updateProfile(full_name: string): Promise<User> {
    return apiRequest<User>('/users/profile', {
      method: 'PATCH',
      body: JSON.stringify({ full_name }),
    });
  },

  changePassword(current_password: string, new_password: string): Promise<{ message: string }> {
    return apiRequest('/users/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    });
  },

  submitContact(payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Promise<{ message: string }> {
    return apiRequest('/contact', { method: 'POST', body: JSON.stringify(payload) }, false);
  },
};
