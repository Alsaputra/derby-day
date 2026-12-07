// Derby Day — the DOM interface: the scoreboard, the match clock, the goal
// banner, the event log and the overlays. The canvas paints the match; this
// module paints the words around it.
import { SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './config.js';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      clock: document.getElementById('clock'),
      scoreHome: document.getElementById('score-home'),
      scoreAway: document.getElementById('score-away'),
      shotsHome: document.getElementById('shots-home'),
      shotsAway: document.getElementById('shots-away'),
      log: document.getElementById('log'),
      banner: document.getElementById('banner'),
      bannerTitle: document.getElementById('banner-title'),
      bannerSub: document.getElementById('banner-sub'),
      hint: document.getElementById('hint'),
      status: document.getElementById('status'),
      title: document.getElementById('overlay-title'),
      paused: document.getElementById('overlay-paused'),
      fulltime: document.getElementById('overlay-fulltime'),
      ftResult: document.getElementById('ft-result'),
      ftScore: document.getElementById('ft-score'),
      ftDetail: document.getElementById('ft-detail'),
    };
    this.lastLogLength = -1;
    this.lastBanner = null;
  }

  update(world, screen) {
    const { score, clock, shots } = world.state;
    this.el.clock.textContent = fmtClock(clock);
    this.el.clock.classList.toggle('low', clock <= 15 && screen === SCREEN_PLAY);
    this.el.scoreHome.textContent = String(score.home);
    this.el.scoreAway.textContent = String(score.away);
    this.el.shotsHome.textContent = String(shots.home);
    this.el.shotsAway.textContent = String(shots.away);

    const banner = world.state.banner;
    const bannerKey = banner ? `${banner.title}|${banner.sub}` : '';
    if (bannerKey !== this.lastBanner) {
      this.lastBanner = bannerKey;
      if (banner) {
        this.el.bannerTitle.textContent = banner.title;
        this.el.bannerSub.textContent = banner.sub;
        this.el.banner.classList.add('show');
      } else {
        this.el.banner.classList.remove('show');
      }
    }

    if (world.state.log.length !== this.lastLogLength) {
      this.lastLogLength = world.state.log.length;
      this.el.log.innerHTML = '';
      for (const entry of world.state.log.slice(0, 5)) {
        const li = document.createElement('li');
        li.textContent = entry.text;
        if (entry.kind === 'goal') li.className = 'log-goal';
        this.el.log.appendChild(li);
      }
      const latest = world.state.log[0];
      if (latest) this.el.status.textContent = latest.text;
    }

    this.el.hud.classList.toggle('hidden', screen === SCREEN_TITLE);
    this.el.title.classList.toggle('hidden', screen !== SCREEN_TITLE);
    this.el.paused.classList.toggle('hidden', screen !== SCREEN_PAUSED);
    this.el.fulltime.classList.toggle('hidden', screen !== SCREEN_FULLTIME);
    if (screen === SCREEN_FULLTIME) {
      const result = score.home > score.away
        ? 'CRIMSON WIN THE DERBY'
        : score.home < score.away
          ? 'AZURE WIN THE DERBY'
          : 'A DERBY DRAW';
      this.el.ftResult.textContent = result;
      this.el.ftScore.textContent = `${score.home} – ${score.away}`;
      this.el.ftDetail.textContent = score.home === score.away
        ? 'Dead level after two minutes — honours shared at Derby Day.'
        : `Full time at Derby Day: Crimson ${score.home}, Azure ${score.away}.`;
    }
    this.el.hint.innerHTML = screen === SCREEN_PLAY
      ? '<b>← ↑ ↓ → / WASD</b> move &nbsp; <b>Space</b> shoot &nbsp; <b>X</b> pass &nbsp; <b>Q</b> switch player &nbsp; <b>P</b> pause &nbsp; <b>M</b> mute'
      : '';
    // An empty hint still renders as a white pill — hide it off the pitch.
    this.el.hint.classList.toggle('hidden', screen !== SCREEN_PLAY);
    // The full-time overlay already says FULL TIME — never stack the banner
    // card on top of it.
    if (screen === SCREEN_FULLTIME) this.el.banner.classList.remove('show');
  }
}
