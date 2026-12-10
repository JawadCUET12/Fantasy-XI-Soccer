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

    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Amina Rahman');
    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.type(screen.getByLabelText('Confirm password'), 'securepass123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(authMethods.createAccount).toHaveBeenCalledWith({
      displayName: 'Amina Rahman',
      email: 'amina@example.com',
      password: 'securepass123',
    }));
  });

  it('shows a validation error and does not create an account when passwords differ', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Amina Rahman');
    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.type(screen.getByLabelText('Confirm password'), 'differentpass');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByRole('alert').textContent).toContain('passwords do not match');
    expect(authMethods.createAccount).not.toHaveBeenCalled();
  });

  it('shows Firebase signup failures during account creation', async () => {
    const user = userEvent.setup();
    authMethods.createAccount.mockRejectedValueOnce(new Error('Email already in use'));
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Create an account' }));
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Amina Rahman');
    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.type(screen.getByLabelText('Confirm password'), 'securepass123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Email already in use');
  });

  it('signs in with the submitted email and password', async () => {
    const user = userEvent.setup();
    render(<AuthPage firebaseConfigured />);

    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(authMethods.signInWithEmail).toHaveBeenCalledWith({
      email: 'amina@example.com',
      password: 'securepass123',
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

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Google sign-in failed');
  });

  it('displays the message from a Google authentication error', async () => {
    const user = userEvent.setup();
    authMethods.signInWithGoogle.mockRejectedValueOnce(new Error('Google provider disabled'));
    render(<AuthPage firebaseConfigured />);

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Google provider disabled');
  });

  it('shows authentication failures to the user', async () => {
    const user = userEvent.setup();
    authMethods.signInWithEmail.mockRejectedValueOnce(new Error('Invalid credentials'));
    render(<AuthPage firebaseConfigured />);

    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Invalid credentials');
  });

  it('shows a fallback for non-Error email authentication failures', async () => {
    const user = userEvent.setup();
    authMethods.signInWithEmail.mockRejectedValueOnce('denied');
    render(<AuthPage firebaseConfigured />);

    await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'amina@example.com');
    await user.type(screen.getByLabelText('Password'), 'securepass123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Authentication failed. Please try again.');
  });

  it('explains missing Firebase configuration and disables auth actions', () => {
    render(<AuthPage firebaseConfigured={false} />);

    expect(screen.getByRole('alert').textContent).toContain('.env.local');
    expect(screen.getByRole('button', { name: 'Continue with Google' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(true);
  });
});
