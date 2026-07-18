import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import {
  requestTechAccess,
  TechAuthProvider,
  useTechAuthStore,
  useAppStore,
  TECH_PASSWORD,
} from '../../src/shared';
import { resetStores } from '../helpers/resetStores';

/**
 * Фаза 5, REQ-5.6 (US4, tech-auth-persisted-two-paths): tech-auth session-only + единый вход без
 * нативных prompt/alert.
 * - isTechAuth не персистится (session-only) — не попадает в app-cache;
 * - requestTechAccess: единый путь (authed → сразу вкладка; иначе форма);
 * - форма: верный пароль → доступ + вкладка tech; неверный → inline-ошибка, доступ закрыт.
 */

describe('Фаза 5 REQ-5.6 — requestTechAccess (единый путь входа)', () => {
  beforeEach(() => {
    resetStores();
    useTechAuthStore.setState({ isOpen: false });
  });
  afterEach(() => cleanup());

  it('без доступа → открывает форму (не переключает вкладку)', () => {
    requestTechAccess();
    expect(useTechAuthStore.getState().isOpen).toBe(true);
    expect(useAppStore.getState().activeTab).toBe('wholesale');
  });

  it('с доступом → сразу переключает на tech, форму не открывает', () => {
    useAppStore.setState({ isTechAuth: true });
    requestTechAccess();
    expect(useAppStore.getState().activeTab).toBe('tech');
    expect(useTechAuthStore.getState().isOpen).toBe(false);
  });
});

describe('Фаза 5 REQ-5.6 — isTechAuth session-only (не персистится)', () => {
  beforeEach(() => {
    resetStores();
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  it('app-cache persist НЕ содержит isTechAuth после установки доступа', () => {
    useAppStore.setState({ isTechAuth: true });
    const env = JSON.parse(localStorage.getItem('app-cache') ?? '{}') as { state?: Record<string, unknown> };
    expect(env.state?.isTechAuth).toBeUndefined();
  });
});

describe('Фаза 5 REQ-5.6 — форма пароля (без нативных prompt/alert)', () => {
  beforeEach(() => {
    resetStores();
    useTechAuthStore.setState({ isOpen: false });
  });
  afterEach(() => cleanup());

  it('неверный пароль → inline-ошибка, доступ закрыт', () => {
    render(<TechAuthProvider />);
    act(() => useTechAuthStore.setState({ isOpen: true }));

    fireEvent.change(screen.getByPlaceholderText('Пароль'), { target: { value: 'неверно' } });
    fireEvent.click(screen.getByText('Войти'));

    expect(screen.getByText('Неверный пароль')).toBeInTheDocument();
    expect(useAppStore.getState().isTechAuth).toBe(false);
  });

  it('верный пароль → доступ открыт и активна вкладка tech', () => {
    render(<TechAuthProvider />);
    act(() => useTechAuthStore.setState({ isOpen: true }));

    fireEvent.change(screen.getByPlaceholderText('Пароль'), { target: { value: TECH_PASSWORD } });
    fireEvent.click(screen.getByText('Войти'));

    expect(useAppStore.getState().isTechAuth).toBe(true);
    expect(useAppStore.getState().activeTab).toBe('tech');
    expect(useTechAuthStore.getState().isOpen).toBe(false);
  });
});
