import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { players } from '../players';
import { signOutUser } from '../src/firebaseAuth';

const authHarness = vi.hoisted(() => ({
  user: null,
  listener: null,
}));

vi.mock('../src/firebaseAuth', () => ({
  firebaseConfigured: true,
  subscribeToAuth: callback => {
    authHarness.listener = callback;
    callback(authHarness.user);
    return () => {};
  },
  createAccount: vi.fn(),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(async () => {
    authHarness.user = null;
    authHarness.listener?.(null);
  }),
}));

const initialStarters = ['mitul', 'tariq', 'topu', 'rahmat', 'saad', 'jamal', 'morsalin', 'shamit', 'rakib', 'fahim', 'emon'];
const teamStorageKey = 'tigers-xi:test-user';

function savedTeam(overrides = {}) {
  return {
    teamName: 'Test Tigers',
    formation: '4-3-3',
    starters: [...initialStarters],
    squad: [...initialStarters],
    ...overrides,
  };
}

function renderWithSavedTeam(team) {
  localStorage.setItem(teamStorageKey, JSON.stringify(team));
  return render(<App />);
}

beforeEach(() => {
  localStorage.clear();
  authHarness.user = { uid: 'test-user', displayName: 'Test Manager', email: 'manager@example.com' };
  authHarness.listener = null;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Fantasy XI app', () => {
  it('renders the initial 11-player lineup and squad totals', () => {
    render(<App />);

    expect(screen.getByDisplayValue('Dhaka Tigers')).toBeTruthy();
    expect(screen.getByDisplayValue('4-3-3')).toBeTruthy();
    expect(screen.getByText('TEAM VALUE').nextElementSibling.textContent).toContain('/ 100');
    expect(document.querySelectorAll('.pitch-player.filled')).toHaveLength(11);
  });

  it('renders a clearly labeled sample community post', () => {
    render(<App />);

    expect(screen.getByRole('article', { name: 'Sample community post' })).toBeTruthy();
    expect(screen.getByText('Mina Rahman')).toBeTruthy();
    expect(screen.getByText(/Derby day XI is locked in!/)).toBeTruthy();
  });

  it('updates the team name and persists the lineup', async () => {
    const user = userEvent.setup();
    render(<App />);
    const setItemSpy = vi.spyOn(localStorage, 'setItem');

    const teamName = screen.getByRole('textbox', { name: 'Team name' });
    await user.clear(teamName);
    await user.type(teamName, 'River Rovers');

    expect(screen.getByDisplayValue('River Rovers')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).teamName).toBe('River Rovers');
    expect(setItemSpy).toHaveBeenCalledWith(teamStorageKey, expect.stringContaining('"teamName":"River Rovers"'));
  });

  it('filters the player pool by position and search text', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'GK' }));
    expect(screen.getByText('M. Srabon').closest('.roster-player')).toBeTruthy();
    expect(screen.queryByText('Rakib Hossain')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'ALL' }));
    await user.type(screen.getByPlaceholderText('Search players or clubs'), 'Bashundhara');
    expect(screen.getAllByText(/Bashundhara Kings/i).length).toBeGreaterThan(0);
  });

  it('changes formation and adjusts the pitch slot count', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox'), '4-4-2');

    expect(screen.getByDisplayValue('4-4-2')).toBeTruthy();
    expect(document.querySelectorAll('.pitch-player')).toHaveLength(11);
  });

  it('adds a player who has no matching open slot to the bench', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Add Mehedi Hasan Srabon' }));
    expect(screen.getByText('M. Srabon')).toBeTruthy();
  });

  it('clears a starting slot and validates the lineup before locking', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(document.querySelectorAll('.pitch-player.filled')[0]);
    expect(document.querySelectorAll('.pitch-player.filled')).toHaveLength(10);

    await user.click(screen.getByRole('button', { name: /Lock my XI/ }));
    expect(screen.getByRole('status').textContent).toContain('Fill all 11 spots');
  });

  it('locks a complete lineup within budget', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Lock my XI/ }));
    expect(screen.getByRole('status').textContent).toContain('Lineup locked in');
  });

  it('restores a saved team from localStorage', () => {
    localStorage.setItem(teamStorageKey, JSON.stringify({
      teamName: 'Saved XI',
      formation: '3-5-2',
      starters: ['mitul', null, null, null, null, null, null, null, null, null, null],
      squad: ['mitul'],
    }));

    render(<App />);

    expect(screen.getByDisplayValue('Saved XI')).toBeTruthy();
    expect(screen.getByDisplayValue('3-5-2')).toBeTruthy();
  });

  it('falls back to the default team when saved data is malformed', () => {
    localStorage.setItem(teamStorageKey, '{invalid json');

    render(<App />);

    expect(screen.getByDisplayValue('Dhaka Tigers')).toBeTruthy();
    expect(screen.getByDisplayValue('4-3-3')).toBeTruthy();
    expect(document.querySelectorAll('.pitch-player.filled')).toHaveLength(11);
  });

  it('treats a null squad entry as having no price', () => {
    const starters = [null, ...initialStarters.slice(1)];
    renderWithSavedTeam({ ...savedTeam({ starters, squad: [null, ...starters.slice(1)] }) });
    const expectedValue = starters.slice(1).reduce((total, id) => total + players.find(player => player.id === id).price, 0).toFixed(1);

    expect(document.querySelector('.budget strong').textContent).toContain(expectedValue);
    expect(document.querySelectorAll('.pitch-player.open')).toHaveLength(1);
  });

  it('does nothing when an already empty pitch slot is clicked', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[0] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: starters.filter(Boolean) }));

    await user.click(document.querySelector('.pitch-player.open'));

    expect(document.querySelectorAll('.pitch-player.open')).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('adds a goalkeeper directly into an open goalkeeper slot', async () => {
    const user = userEvent.setup();
    const starters = [null, ...initialStarters.slice(1)];
    renderWithSavedTeam(savedTeam({ starters, squad: starters.filter(Boolean) }));

    await user.click(screen.getByRole('button', { name: 'Add Mitul Marma' }));

    expect(document.querySelector('.pitch-player.gk').textContent).toContain('M. Marma');
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).starters[0]).toBe('mitul');
  });

  it('adds a defender into an open defensive slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[1] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: starters.filter(Boolean) }));

    await user.click(screen.getByRole('button', { name: 'Add Shakil Ahad Topu' }));

    expect(document.querySelector('.pitch-player.def').textContent).toContain('S. A. Topu');
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).starters[1]).toBe('shakil');
  });

  it('adds a midfielder into an open midfield slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[5] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: starters.filter(Boolean) }));

    await user.click(screen.getByRole('button', { name: 'Add Papon Singh' }));

    expect(document.querySelector('.pitch-player.mid').textContent).toContain('P. Singh');
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).starters[5]).toBe('papon');
  });

  it('adds a forward into an open attacking slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[8] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: starters.filter(Boolean) }));

    await user.click(screen.getByRole('button', { name: 'Add Mohammad Ibrahim' }));

    expect(document.querySelector('.pitch-player.fwd').textContent).toContain('M. Ibrahim');
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).starters[8]).toBe('ibrahim');
  });

  it('adds a player to the bench when no matching slot is open', async () => {
    const user = userEvent.setup();
    renderWithSavedTeam(savedTeam());

    await user.click(screen.getByRole('button', { name: 'Add Pappu Hossain' }));

    expect(screen.getByRole('status').textContent).toContain('P. Hossain added to your bench');
    expect(screen.getByText('P. Hossain').closest('.bench-player')).toBeTruthy();
  });

  it('promotes a bench player into a matching open slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[1] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: [...starters.filter(Boolean), 'shakil'] }));

    await user.click(screen.getByRole('button', { name: /S\. A\. Topu/ }));

    expect(document.querySelector('.pitch-player.def').textContent).toContain('S. A. Topu');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('promotes a goalkeeper into an open goalkeeper slot', async () => {
    const user = userEvent.setup();
    const starters = [null, ...initialStarters.slice(1)];
    renderWithSavedTeam(savedTeam({ starters, squad: [...starters.filter(Boolean), 'pappu'] }));

    await user.click(screen.getByRole('button', { name: /P\. Hossain/ }));

    expect(document.querySelector('.pitch-player.gk').textContent).toContain('P. Hossain');
  });

  it('promotes a midfielder into an open midfield slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[5] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: [...starters.filter(Boolean), 'papon'] }));

    await user.click(screen.getByRole('button', { name: /P\. Singh/ }));

    expect(document.querySelector('.pitch-player.mid').textContent).toContain('P. Singh');
  });

  it('promotes a forward into an open attacking slot', async () => {
    const user = userEvent.setup();
    const starters = [...initialStarters];
    starters[8] = null;
    renderWithSavedTeam(savedTeam({ starters, squad: [...starters.filter(Boolean), 'ibrahim'] }));

    await user.click(screen.getByRole('button', { name: /M\. Ibrahim/ }));

    expect(document.querySelector('.pitch-player.fwd').textContent).toContain('M. Ibrahim');
  });

  it('notifies when a bench player has no matching open slot', async () => {
    const user = userEvent.setup();
    renderWithSavedTeam(savedTeam({ squad: [...initialStarters, 'pappu'] }));

    await user.click(screen.getByRole('button', { name: /P\. Hossain/ }));

    expect(screen.getByRole('status').textContent).toContain('No open GK spot');
  });

  it('removes a bench player without triggering promotion', async () => {
    const user = userEvent.setup();
    renderWithSavedTeam(savedTeam({ squad: [...initialStarters, 'pappu'] }));

    await user.click(screen.getByRole('button', { name: 'Remove Pappu Hossain' }));

    expect(document.querySelector('.bench-player')).toBeNull();
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).squad).not.toContain('pappu');
    expect(document.querySelectorAll('.pitch-player.filled')).toHaveLength(11);
  });

  it('blocks adding players when the squad has reached its limit', async () => {
    const squad = [...initialStarters, ...players.map(player => player.id).filter(id => !initialStarters.includes(id))].slice(0, 18);
    renderWithSavedTeam(savedTeam({ squad }));
    const addHamza = screen.getByRole('button', { name: 'Add Hamza Choudhury' });

    expect(addHamza.disabled).toBe(true);
    const reactPropsKey = Object.keys(addHamza).find(key => key.startsWith('__reactProps$'));
    await act(async () => addHamza[reactPropsKey].onClick());

    expect(screen.getByRole('status').textContent).toContain('Your squad is full');
    expect(JSON.parse(localStorage.getItem(teamStorageKey)).squad).toHaveLength(18);
  });

  it('rejects locking a lineup whose squad is over budget', async () => {
    const user = userEvent.setup();
    renderWithSavedTeam(savedTeam({ squad: players.map(player => player.id) }));

    expect(screen.getByText('TEAM VALUE').nextElementSibling.className).toContain('over-budget');
    await user.click(screen.getByRole('button', { name: /Lock my XI/ }));

    expect(screen.getByRole('status').textContent).toContain('over the 100 credit limit');
  });

  it('shows the sign-in page when there is no authenticated user', () => {
    authHarness.user = null;
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Welcome back.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create an account' })).toBeTruthy();
  });

  it('signs the current user out and returns to the sign-in page', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('Test Manager')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sign out Test Manager' }));

    expect(screen.getByRole('heading', { name: 'Welcome back.' })).toBeTruthy();
  });

  it('shows a message when sign-out fails', async () => {
    const user = userEvent.setup();
    signOutUser.mockRejectedValueOnce(new Error('Network unavailable'));
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Sign out Test Manager' }));

    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Could not sign out: Network unavailable');
  });

  it('uses a fallback message for non-Error sign-out failures', async () => {
    const user = userEvent.setup();
    signOutUser.mockRejectedValueOnce('offline');
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Sign out Test Manager' }));

    expect(screen.getByRole('status').textContent).toContain('Could not sign out. Please try again.');
  });

  it('clears transient sign-out errors after the toast timeout', async () => {
    vi.useFakeTimers();
    signOutUser.mockRejectedValueOnce(new Error('Network unavailable'));
    render(<App />);

    const signOutButton = screen.getByRole('button', { name: 'Sign out Test Manager' });
    const reactPropsKey = Object.keys(signOutButton).find(key => key.startsWith('__reactProps$'));
    await act(async () => signOutButton[reactPropsKey].onClick());
    expect(screen.getByRole('status').textContent).toContain('Network unavailable');

    await act(async () => vi.advanceTimersByTime(2200));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('uses a safe display label when the authenticated user has no profile fields', () => {
    authHarness.user = { uid: 'anonymous-profile' };
    render(<App />);

    expect(screen.getByRole('button', { name: 'Sign out Player' })).toBeTruthy();
  });

  it('keeps lineup data separate for different user accounts', async () => {
    const user = userEvent.setup();
    const firstUser = authHarness.user;
    render(<App />);

    const teamName = screen.getByRole('textbox', { name: 'Team name' });
    await user.clear(teamName);
    await user.type(teamName, 'First Tigers');
    expect(JSON.parse(localStorage.getItem('tigers-xi:test-user')).teamName).toBe('First Tigers');

    authHarness.user = { uid: 'second-user', email: 'second@example.com' };
    await act(async () => authHarness.listener(authHarness.user));
    expect(screen.getByDisplayValue('Dhaka Tigers')).toBeTruthy();

    const secondTeamName = screen.getByRole('textbox', { name: 'Team name' });
    await user.clear(secondTeamName);
    await user.type(secondTeamName, 'Second Tigers');
    expect(JSON.parse(localStorage.getItem('tigers-xi:second-user')).teamName).toBe('Second Tigers');

    authHarness.user = firstUser;
    await act(async () => authHarness.listener(firstUser));
    expect(screen.getByDisplayValue('First Tigers')).toBeTruthy();
  });
});
