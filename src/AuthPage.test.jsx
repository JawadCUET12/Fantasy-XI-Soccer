import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthPage from './AuthPage';

const authMethods = vi.hoisted(() => ({
  createAccount: vi.fn(),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

vi.mock('./firebaseAuth', () => authMethods);

const accountDetails = {
  displayName: 'Amina Rahman',
  email: 'amina@example.com',
  password: 'securepass123',
};

async function fillCreateAccountForm(user, options = {}) {
  const { confirmPassword = accountDetails.password, ...details } = options;
  const values = { ...accountDetails, ...details, confirmPassword };
  await user.click(screen.getByRole('button', { name: 'Create an account' }));
  await user.type(screen.getByRole('textbox', { name: 'Full name' }), values.displayName);
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), values.email);
  await user.type(screen.getByLabelText('Password'), values.password);
  await user.type(screen.getByLabelText('Confirm password'), values.confirmPassword);
}

async function fillSignInForm(user, details = {}) {
  const values = { email: accountDetails.email, password: accountDetails.password, ...details };
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), values.email);
  await user.type(screen.getByLabelText('Password'), values.password);
}

async function expectAlertContaining(message) {
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain(message);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('account access page', () => {
  it('matches the unconfigured sign-in page snapshot', () => {
    const { asFragment } = render(<AuthPage firebaseConfigured={false} />);

    expect(asFragment()).toMatchSnapshot();
  });

  it('creates an email account with the submitted profile details', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await fillCreateAccountForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(authMethods.createAccount).toHaveBeenCalledWith({
      ...accountDetails,
    }));
  });

  it('shows a validation error and does not create an account when passwords differ', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await fillCreateAccountForm(user, { confirmPassword: 'differentpass' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByRole('alert').textContent).toContain('passwords do not match');
    expect(authMethods.createAccount).not.toHaveBeenCalled();
  });

  it('shows Firebase signup failures during account creation', async () => {
    const user = userEvent.setup();
    authMethods.createAccount.mockRejectedValueOnce(new Error('Email already in use'));
    render(<AuthPage firebaseConfigured />);

    await fillCreateAccountForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await expectAlertContaining('Email already in use');
  });

  it('signs in with the submitted email and password', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await fillSignInForm(user);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(authMethods.signInWithEmail).toHaveBeenCalledWith({
      email: accountDetails.email,
      password: accountDetails.password,
    }));
  });

  it('offers Google sign-in from both account modes', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(authMethods.signInWithGoogle).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Welcome back.' })).toBeTruthy();
  });

  it('displays errors returned by Google sign-in', async () => {
    const user = userEvent.setup();
    authMethods.signInWithGoogle.mockRejectedValueOnce('popup blocked');
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }));

    await expectAlertContaining('Google sign-in failed');
  });

  it('displays the message from a Google authentication error', async () => {
    const user = userEvent.setup();
    authMethods.signInWithGoogle.mockRejectedValueOnce(new Error('Google provider disabled'));
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }));

    await expectAlertContaining('Google provider disabled');
  });

  it('shows authentication failures to the user', async () => {
    const user = userEvent.setup();
    authMethods.signInWithEmail.mockRejectedValueOnce(new Error('Invalid credentials'));
    render(<AuthPage firebaseConfigured />);

    await fillSignInForm(user);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await expectAlertContaining('Invalid credentials');
  });

  it('shows a fallback for non-Error email authentication failures', async () => {
    const user = userEvent.setup();
    authMethods.signInWithEmail.mockRejectedValueOnce('denied');
    render(<AuthPage firebaseConfigured />);

    await fillSignInForm(user);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await expectAlertContaining('Authentication failed. Please try again.');
  });

  it('explains missing Firebase configuration and disables auth actions', () => {
    render(<AuthPage firebaseConfigured={false} />);

    expect(screen.getByRole('alert').textContent).toContain('.env.local');
    expect(screen.getByRole('button', { name: 'Continue with Google' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(true);
  });
});
