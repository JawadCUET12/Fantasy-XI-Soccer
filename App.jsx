import { useEffect, useMemo, useState } from 'react';
import { formations, players } from './players';
import AuthPage from './src/AuthPage';
import { firebaseConfigured, signOutUser, subscribeToAuth } from './src/firebaseAuth';
import './style.css';

const initialStarters = ['mitul', 'tariq', 'topu', 'rahmat', 'saad', 'jamal', 'morsalin', 'shamit', 'rakib', 'fahim', 'emon'];
const loadTeam = storageKey => {
  try { return JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { return null; }
};

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => subscribeToAuth(nextUser => {
    setUser(nextUser);
    setAuthReady(true);
  }), []);

  if (!authReady) return <main className="auth-page" role="status">Loading your account…</main>;
  if (!user) return <AuthPage firebaseConfigured={firebaseConfigured} />;

  return <FantasyApp key={user.uid} user={user} />;
}

function FantasyApp({ user }) {
  const storageKey = `tigers-xi:${user.uid}`;
  const saved = useMemo(() => loadTeam(storageKey), [storageKey]);
  const [teamName, setTeamName] = useState(saved?.teamName || 'Dhaka Tigers');
  const [formation, setFormation] = useState(saved?.formation || '4-3-3');
  const [starters, setStarters] = useState(saved?.starters || initialStarters);
  const [squad, setSquad] = useState(saved?.squad || [...initialStarters, 'sujon', 'isa', 'abdullah', 'sohel', 'ridoy', 'kirmane', 'sumon']);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const playerById = useMemo(() => Object.fromEntries(players.map(player => [player.id, player])), []);
  const startersByPosition = useMemo(() => {
    const groups = { GK: [starters[0] || null], DEF: [], MID: [], FWD: [] };
    let index = 1;
    for (const position of ['DEF', 'MID', 'FWD']) {
      for (let i = 0; i < formations[formation][position]; i++) groups[position].push(starters[index++] || null);
    }
    return groups;
  }, [formation, starters]);
  const usedBudget = squad.reduce((total, id) => total + (playerById[id]?.price || 0), 0);
  const averageRating = starters.filter(Boolean).reduce((total, id) => total + playerById[id].rating, 0) / Math.max(starters.filter(Boolean).length, 1);
  const bench = squad.filter(id => !starters.includes(id));
  const filteredPlayers = players.filter(player => !squad.includes(player.id)
    && (filter === 'ALL' || player.pos === filter)
    && `${player.name} ${player.club}`.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify({ teamName, formation, starters, squad }));
  }, [storageKey, teamName, formation, starters, squad]);

  function notify(message) {
    setToast(message);
    window.setTimeout(() => setToast(''), 2200);
  }

  function chooseFormation(nextFormation) {
    const current = startersByPosition;
    const next = [current.GK[0]];
    for (const position of ['DEF', 'MID', 'FWD']) {
      const needed = formations[nextFormation][position];
      next.push(...current[position].slice(0, needed));
      while (next.length < 1 + ['DEF', 'MID', 'FWD'].slice(0, ['DEF', 'MID', 'FWD'].indexOf(position) + 1).reduce((sum, pos) => sum + formations[nextFormation][pos], 0)) next.push(null);
    }
    setStarters(next);
    setFormation(nextFormation);
  }

  function addPlayer(player) {
    if (squad.length >= 18) return notify('Your squad is full. Remove a player first.');
    const openIndex = starters.findIndex((id, index) => !id && ((index === 0 && player.pos === 'GK') || (index > 0 && player.pos === (index <= formations[formation].DEF ? 'DEF' : index <= formations[formation].DEF + formations[formation].MID ? 'MID' : 'FWD'))));
    setSquad(current => [...current, player.id]);
    if (openIndex !== -1) setStarters(current => current.map((id, index) => index === openIndex ? player.id : id));
    else notify(`${player.short} added to your bench`);
  }

  function promote(id) {
    const player = playerById[id];
    const targetIndex = starters.findIndex((slot, index) => !slot && ((index === 0 && player.pos === 'GK') || (index > 0 && player.pos === (index <= formations[formation].DEF ? 'DEF' : index <= formations[formation].DEF + formations[formation].MID ? 'MID' : 'FWD'))));
    if (targetIndex < 0) return notify(`No open ${player.pos} spot. Change formation or clear a slot.`);
    setStarters(current => current.map((slot, index) => index === targetIndex ? id : slot));
  }

  function clearSlot(index) {
    if (!starters[index]) return;
    setStarters(current => current.map((id, slot) => slot === index ? null : id));
  }

  function saveLineup() {
    if (starters.some(slot => !slot)) return notify('Fill all 11 spots before locking your lineup.');
    if (usedBudget > 100) return notify('Your squad is over the 100 credit limit.');
    notify('Lineup locked in. Let’s play!');
  }

  async function handleSignOut() {
    try {
      await signOutUser();
    } catch (error) {
      notify(error instanceof Error ? `Could not sign out: ${error.message}` : 'Could not sign out. Please try again.');
    }
  }

  const userName = user.displayName || user.email || 'Player';
  const userInitials = user.displayName
    ? user.displayName.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()
    : userName.slice(0, 2).toUpperCase();

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#home" aria-label="Goal XI home"><span className="brand-mark">XI</span><span>GOAL<span className="brand-accent">XI</span><small>FANTASY FOOTBALL</small></span></a>
      <nav className="main-nav"><a className="active" href="#squad">My squad</a><a href="#players">Players</a><a href="#matchday">Matchday</a></nav>
      <div className="account-controls">
        <span className="account-name">{userName}</span>
        <button className="profile-button" aria-label={`Sign out ${userName}`} onClick={handleSignOut}>{userInitials}</button>
      </div>
    </header>

    <section className="hero" id="home">
      <div className="hero-copy"><div className="eyebrow"><span className="live-dot" /> BANGLADESH FANTASY · GAME PREVIEW</div><h1>Build your <em>legacy.</em></h1><p>Pick your XI. Back the Tigers. Rule the pitch.</p>
        <div className="hero-actions"><a className="primary-button" href="#players">Pick your players <span>↗</span></a><span className="manager-count"><strong>{players.length}</strong> Bangladesh player cards</span></div>
      </div>
      <div className="hero-stamp" aria-label="Bangladesh Tigers"><span className="stamp-ball">⚽</span><span className="stamp-name">THE TIGERS</span><span className="stamp-sub">ONE TEAM · ONE DREAM</span></div>
      <span className="hero-watermark">XI</span>
    </section>

    <section className="match-banner" id="matchday"><span className="match-tag">GAME PREVIEW</span><strong>The Tigers XI <span className="vs">VS</span> Dhaka Rivals</strong><span className="match-time">PRACTICE ROUND <b>·</b> BUILD YOUR XI</span><span className="match-pulse" /></section>

    <div className="content-grid" id="squad">
      <section className="squad-panel">
        <div className="section-heading"><div><div className="eyebrow muted">YOUR TEAM</div><h2>Pick your starting XI</h2></div><button className="save-button" onClick={saveLineup}>Lock my XI <span>→</span></button></div>
        <div className="team-tools"><label className="team-name"><span>TEAM NAME</span><input value={teamName} maxLength={22} onChange={event => setTeamName(event.target.value)} aria-label="Team name" /></label><label className="formation-select"><span>FORMATION</span><select value={formation} onChange={event => chooseFormation(event.target.value)}>{Object.keys(formations).map(item => <option key={item}>{item}</option>)}</select></label><div className="budget"><span>TEAM VALUE</span><strong className={usedBudget > 100 ? 'over-budget' : ''}>{usedBudget.toFixed(1)} <small>/ 100</small></strong><div className="budget-track"><i style={{ width: `${Math.min(usedBudget, 100)}%` }} /></div></div></div>
        <div className="pitch-wrap"><div className="pitch-lines"><div className="pitch-center" /><div className="pitch-box top-box" /><div className="pitch-box bottom-box" /><div className="pitch-circle" /></div>
          <div className="pitch-rows keeper-row">{renderSlot('GK', 0)}</div>
          <div className="pitch-rows">{startersByPosition.DEF.map((id, index) => renderSlot('DEF', 1 + index, id))}</div>
          <div className="pitch-rows">{startersByPosition.MID.map((id, index) => renderSlot('MID', 1 + formations[formation].DEF + index, id))}</div>
          <div className="pitch-rows forwards-row">{startersByPosition.FWD.map((id, index) => renderSlot('FWD', 1 + formations[formation].DEF + formations[formation].MID + index, id))}</div>
        </div>
        <div className="bench-header"><div><span className="eyebrow muted">READY WHEN CALLED</span><h3>Substitutes <small>{bench.length}/7</small></h3></div><span className="bench-hint">Tap a player to promote</span></div>
        <div className="bench-list">{bench.length ? bench.map(id => { const p = playerById[id]; return <button className="bench-player" key={id} onClick={() => promote(id)}><span className={`player-avatar ${p.pos.toLowerCase()}`}>{p.name.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><span className="bench-info"><strong>{p.short}</strong><small>{p.pos} · {p.club}</small></span><span className="bench-rating">{p.rating}</span><span className="bench-plus">↗</span><span role="button" tabIndex={0} className="remove-player" aria-label={`Remove ${p.name}`} onClick={event => { event.stopPropagation(); setSquad(current => current.filter(playerId => playerId !== id)); }}>×</span></button>; }) : <div className="empty-bench">Choose players from the roster to build your bench.</div>}</div>
      </section>

      <aside className="side-column" id="players">
        <section className="rating-card"><div className="rating-copy"><span className="eyebrow">SQUAD RATING</span><strong>{averageRating.toFixed(1)}</strong><span className="rating-caption">Your XI is looking sharp <b>↗</b></span></div><div className="rating-ring"><span>XI</span></div></section>
        <section className="player-picker"><div className="picker-heading"><div><div className="eyebrow muted">THE PLAYER POOL</div><h3>Scout players <span>{filteredPlayers.length}</span></h3></div><span className="pool-flag">🇧🇩</span></div>
          <label className="search-box"><span>⌕</span><input placeholder="Search players or clubs" value={search} onChange={event => setSearch(event.target.value)} /></label>
          <div className="filter-tabs">{['ALL', 'GK', 'DEF', 'MID', 'FWD'].map(pos => <button className={filter === pos ? 'selected' : ''} onClick={() => setFilter(pos)} key={pos}>{pos}</button>)}</div>
          <div className="roster-list">{filteredPlayers.map(player => <article className="roster-player" key={player.id}><span className={`player-avatar ${player.pos.toLowerCase()}`}>{player.name.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><div className="roster-info"><strong>{player.short}{player.heritage && <span className="heritage-tag" title="Bangladeshi heritage">BD</span>}</strong><small>{player.club}</small></div><div className="roster-stats"><strong>{player.rating}</strong><small>{player.pos}</small></div><button className="add-player" onClick={() => addPlayer(player)} disabled={squad.length >= 18} aria-label={`Add ${player.name}`}>+</button></article>)}</div>
          <div className="pool-note"><span>✦</span> Fictional game ratings · Player pool inspired by Bangladesh’s 2025 national squads</div>
        </section>
        <section className="challenge-card"><span className="challenge-icon">♛</span><div><span className="eyebrow">WEEKLY CHALLENGE</span><strong>Derby Day Showdown</strong><small>Build a squad for the big Dhaka derby.</small></div><button aria-label="Open weekly challenge">↗</button></section>
        <article className="community-post" aria-label="Sample community post">
          <div className="community-post-heading"><span className="eyebrow">FROM THE TOUCHLINE</span><span className="sample-post-tag">SAMPLE POST</span></div>
          <div className="community-post-author">
            <span className="community-avatar" aria-hidden="true">MR</span>
            <span className="community-author-info"><strong>Mina Rahman</strong><small>Goal XI manager · 2h</small></span>
            <span className="community-post-menu" aria-hidden="true">•••</span>
          </div>
          <p>Derby day XI is locked in! Going with a 4–3–3 and trusting the Tigers to bring the energy. Who would you put up front?</p>
          <div className="community-post-stats"><span>FORMATION <strong>4–3–3</strong></span><span>SQUAD RATING <strong>78.7</strong></span></div>
          <div className="community-post-activity" aria-label="Sample post activity"><span>♡ 12 likes</span><span>↻ 3 reposts</span><span>4 replies</span></div>
        </article>
      </aside>
    </div>
    <footer className="footer"><span>GOALXI <b>·</b> MADE FOR THE LOVE OF THE GAME</span><span>THE TIGERS’ DEN <b>✦</b> DHAKA, BANGLADESH</span></footer>
    {toast && <div className="toast" role="status">✦ &nbsp;{toast}</div>}
  </main>;

  function renderSlot(position, index, id = starters[index]) {
    const player = id ? playerById[id] : null;
    return <button className={`pitch-player ${player ? 'filled' : 'open'} ${position.toLowerCase()}`} key={`${position}-${index}`} onClick={() => clearSlot(index)} title={player ? `Tap to move ${player.name} to the bench` : `Open ${position} spot`}>
      <span className="kit"><span>{player ? player.name.split(' ').map(part => part[0]).slice(0, 2).join('') : '+'}</span></span>
      <span className="pitch-player-name">{player?.short || `Add ${position}`}</span>
      {player && <span className="pitch-player-rating">{player.rating} · {position}</span>}
    </button>;
  }
}
