// Material-style glyphs for the Now Playing panel (emoji transport symbols render
// as coloured emoji on the Fire tablet).
const JWP_MEDIA_ICONS = {
  play: "M8 5v14l11-7z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  prev: "M6 6h2v12H6zm3.5 6l8.5 6V6z",
  next: "M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z",
  shuffle: "M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z",
  repeat: "M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z",
  repeatOne: "M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z",
  volume: "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
  mute: "M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z",
  note: "M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z",
};

class JarvisWallPanel extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = {
      lights: config.lights || [],
      climate: config.climate || [],
      // Accepts a single entity_id (legacy) or an array — first one in the list that's
      // actually "playing" wins, so a fallback player (e.g. Music Assistant) shows up
      // here too when the primary (e.g. Spotify Connect) isn't the one currently active.
      media_players: Array.isArray(config.media_player)
        ? config.media_player
        : config.media_player
          ? [config.media_player]
          : [],
      // Optional: the device's own volume (e.g. the Fully Kiosk player). Used instead of
      // the active player's volume when that player is outputting on this device —
      // Spotify Connect refuses remote volume for the tablet (VOLUME_CONTROL_DISALLOW).
      volume_entity: config.volume_entity || null,
      alarm: config.alarm || null,
      alarm_modes: config.alarm_modes || null,
      lock: config.lock || null,
      camera: config.camera || null,
      weather: config.weather || null,
      cameras: config.cameras || (config.camera ? [{ entity: config.camera }] : []),
      garage: config.garage || null,
      entrance_light: config.entrance_light || null,
      calendar: config.calendar || null,
      wifi_qr: config.wifi_qr || null,
      scenes: config.scenes || [],
      nav: config.nav || [],
      title: config.title || "J.A.R.V.I.S",
      subtitle: config.subtitle || "Home Automation Interface",
      // {url, token, speaker?}: where a tap on the "Waiting for you" banner asks
      // omarchy-ai to put the question on a speaker (its /question/ask route).
      omarchy_ask: config.omarchy_ask || null,
      // {student_key: "Display name"} for the homework popup.
      homework_names: config.homework_names || {},
      // Options for custom:tesla-3d-card; shows the header icon + hologram popup when set.
      tesla: config.tesla || null,
    };
    if (!this._built) this._build();
  }

  getCardSize() {
    return 10;
  }

  set hass(hass) {
    this._hass = hass;
    this._asstSubscribe(hass);
    this._qSubscribe(hass);
    this._actionSubscribe(hass);
    if (this._planCard) this._planCard.hass = hass;
    if (this._teslaCard) this._teslaCard.hass = hass;
    if (!this._built) return;
    this._updateCamHass();
    const sig = this._watchedEntityIds().map((eid) => this._entitySig(eid)).join(";");
    if (sig === this._lastSig) return;
    this._lastSig = sig;
    this._render();
  }

  _entitySig(eid) {
    const s = this._hass.states[eid];
    if (!s) return eid;
    const a = s.attributes;
    const relevant = [
      "brightness", "media_title", "media_artist", "app_name", "volume_level",
      "supported_features", "current_temperature", "temperature", "hvac_modes",
      "target_temp_step", "message", "start_time", "entity_picture", "humidity",
      "friendly_name", "media_position", "media_position_updated_at",
      "media_duration", "media_album_name", "is_volume_muted", "shuffle", "repeat",
    ].map((k) => a[k]);
    return `${eid}=${s.state}|${relevant.join("|")}|${JSON.stringify(a.open_sensors || "")}|${JSON.stringify(a.forecast || "")}`;
  }

  _sectionChanged(key, ids) {
    const sig = ids.filter(Boolean).map((eid) => this._entitySig(eid)).join(";");
    this._sectionSig = this._sectionSig || {};
    if (this._sectionSig[key] === sig) return false;
    this._sectionSig[key] = sig;
    return true;
  }

  _watchedEntityIds() {
    const cfg = this._config;
    const ids = [
      ...cfg.lights,
      ...cfg.climate,
      ...cfg.media_players,
      cfg.volume_entity,
      cfg.alarm,
      cfg.lock,
      cfg.camera,
      cfg.weather,
      ...cfg.cameras.map((c) => c.entity),
      cfg.garage,
      cfg.entrance_light,
      cfg.calendar,
      cfg.wifi_qr,
      "sensor.hac_homework",
      ...cfg.scenes.map((s) => (typeof s === "string" ? s : s.entity)),
    ].filter(Boolean);
    return ids;
  }

  _build() {
    this._built = true;
    this.innerHTML = `
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;700;900&family=Rajdhani:wght@300;400;500;600;700&family=Share+Tech+Mono&display=swap');
      @keyframes jwp-spinCW { from{transform:rotate(0);} to{transform:rotate(360deg);} }
      @keyframes jwp-spinCCW { from{transform:rotate(360deg);} to{transform:rotate(0);} }
      @keyframes jwp-flicker { 0%,100%{opacity:1;} 93%{opacity:1;} 94%{opacity:.6;} 96%{opacity:1;} 97%{opacity:.8;} 98%{opacity:1;} }
      @keyframes jwp-scan { 0%{transform:translateY(-100%);} 100%{transform:translateY(1000px);} }
      @keyframes jwp-fadeUp { 0%{opacity:0;transform:translateY(8px);} 100%{opacity:1;transform:translateY(0);} }
      @keyframes jwp-blink { 0%,100%{opacity:.35;} 50%{opacity:1;} }
      @keyframes jwp-alarm-flash { 0%,100%{background:rgba(255,40,40,.05); border-color:rgba(255,60,60,.3);} 50%{background:rgba(255,40,40,.35); border-color:#ff3b3b;} }
      .jwp-security-panel.jwp-triggered { animation:jwp-alarm-flash 1s ease-in-out infinite; }
      .jwp-triggered-text { color:#ff5555 !important; text-shadow:0 0 10px rgba(255,60,60,.8); font-weight:700; }
      jarvis-wall-panel, .jwp-root * { box-sizing:border-box; }
      .jwp-root { position:fixed; inset:0; width:100vw; height:100vh; background:#01080c; overflow:hidden; }
      .jwp-plan-bg { position:fixed; inset:0; width:100vw; height:100vh; z-index:0; opacity:0; transform:scale(1.025); transform-origin:50% 50%; transition:opacity .7s cubic-bezier(.22,.61,.36,1),transform .9s cubic-bezier(.22,.61,.36,1); overflow:hidden; pointer-events:none; }
      .jwp-plan-bg > * { width:100%; height:100%; display:block; }
      .jwp-stage { position:absolute; z-index:1; inset:0; background:radial-gradient(ellipse at 50% 35%, rgba(4,37,46,.58) 0%,rgba(2,16,24,.70) 58%,rgba(1,8,12,.82) 100%); font-family:'Rajdhani',sans-serif; color:#7fe9ff; display:flex; flex-direction:column; transition:opacity .48s ease,transform .65s cubic-bezier(.22,.61,.36,1); transform-origin:50% 50%; }
      .jwp-root.jwp-omarchy-active .jwp-plan-bg { z-index:10000; opacity:1; transform:scale(1); pointer-events:auto; }
      .jwp-root.jwp-omarchy-active .jwp-stage { opacity:0; transform:scale(.985); pointer-events:none; }
      .jwp-asst-dock { position:fixed; z-index:10020; left:50%; bottom:clamp(14px,3vh,34px); width:min(92vw,980px); min-height:clamp(74px,13vh,128px); transform:translate(-50%,28px) scale(.96); opacity:0; pointer-events:none; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:#4493f8; font-family:'Share Tech Mono',monospace; background:transparent; border:0; transition:opacity .38s ease,transform .55s cubic-bezier(.22,.61,.36,1); }
      .jwp-root.jwp-omarchy-active .jwp-asst-dock { opacity:1; transform:translate(-50%,0) scale(1); }
      .jwp-asst-dock-line { font-size:clamp(24px,5.2vh,54px); line-height:1; letter-spacing:.06em; white-space:pre; }
      .jwp-asst-dock-meta { display:flex; align-items:center; gap:18px; font-size:clamp(9px,1.35vh,13px); letter-spacing:.32em; text-transform:uppercase; }
      .jwp-asst-action { max-width:62vw; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#8fe3f4; letter-spacing:.12em; }
      .jwp-plan-scanline { position:fixed; z-index:10010; inset:0; pointer-events:none; opacity:0; background:linear-gradient(180deg,transparent 0%,rgba(47,240,255,.10) 49%,rgba(47,240,255,.22) 50%,transparent 52%); transform:translateY(-100%); }
      .jwp-root.jwp-omarchy-active .jwp-plan-scanline { opacity:1; animation:jwp-plan-sweep 1.8s cubic-bezier(.22,.61,.36,1) both; }
      @keyframes jwp-plan-sweep { from{transform:translateY(-100%);} to{transform:translateY(100%);} }
      .jwp-grid-overlay { position:absolute; inset:0; background-image:linear-gradient(rgba(64,224,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(64,224,255,.045) 1px,transparent 1px); background-size:40px 40px; pointer-events:none; }
      .jwp-vignette { position:absolute; inset:0; box-shadow:inset 0 0 220px 30px rgba(0,0,0,.85); pointer-events:none; }
      .jwp-scan { position:absolute; left:0; right:0; height:140px; background:linear-gradient(rgba(120,240,255,.05),transparent); pointer-events:none; animation:jwp-scan 7s linear infinite; }
      .jwp-header { position:relative; display:flex; justify-content:space-between; align-items:center; padding:clamp(6px,1.5vh,16px) clamp(12px,2.5vw,30px); border-bottom:1px solid rgba(90,220,255,.18); flex:none; }
      .jwp-title { font-family:'Orbitron',sans-serif; font-weight:900; font-size:clamp(15px,2.4vh,24px); letter-spacing:4px; color:#eafcff; text-shadow:0 0 16px rgba(90,220,255,.7); }
      .jwp-subtitle { font-size:clamp(8px,1.2vh,12px); letter-spacing:2px; color:#4fb8cf; text-transform:uppercase; margin-left:10px; }
      .jwp-status { display:flex; gap:clamp(10px,2vw,26px); font-family:'Share Tech Mono',monospace; font-size:clamp(9px,1.3vh,12px); letter-spacing:1px; color:#5fd0e6; white-space:nowrap; }
      .jwp-ok { color:#9dffc4; }
      .jwp-body { position:relative; flex:1; display:grid; grid-template-columns:clamp(220px,24vw,360px) 1fr; gap:clamp(8px,1.5vw,18px); padding:clamp(8px,1.5vh,18px) clamp(10px,2vw,24px); min-height:0; overflow:auto; }
      .jwp-sidebar { display:flex; flex-direction:column; gap:clamp(6px,1.2vh,14px); min-height:0; }
      .jwp-panel { border:1px solid rgba(90,220,255,.2); background:rgba(6,26,34,.22); padding:clamp(8px,1.2vh,14px) clamp(10px,1.5vw,18px); }
      .jwp-clockpanel { position:relative; padding:clamp(8px,1.2vh,18px) clamp(10px,1.5vw,20px); overflow:hidden; min-height:clamp(90px,16vh,210px); flex:none; background:linear-gradient(90deg,rgba(1,8,12,.22),rgba(1,8,12,.08)); border-color:rgba(90,220,255,.28); }
      .jwp-clockpanel-inner { position:relative; z-index:2; }
      /* Local assistant state inside the resting command panel. */
      .jwp-asst-viz { position:absolute; inset:0; display:none; flex-direction:column; align-items:center; justify-content:center; gap:1vh; background:#000; z-index:3; pointer-events:none; font-family:'Share Tech Mono',monospace; white-space:pre; overflow:hidden; }
      .jwp-clockpanel.jwp-asst-active { background:#000 !important; }
      .jwp-clockpanel.jwp-asst-active .jwp-asst-viz { display:flex; }
      .jwp-clockpanel.jwp-asst-active .jwp-clockpanel-inner { visibility:hidden; }
      .jwp-asst-line { font-size:clamp(20px,5vh,46px); line-height:1.1; letter-spacing:.06em; }
      .jwp-asst-label { font-size:clamp(9px,1.4vh,13px); letter-spacing:.45em; opacity:.75; }
      .jwp-clock { font-family:'Orbitron',sans-serif; font-weight:300; font-size:clamp(26px,6.5vh,56px); line-height:1; color:#eafcff; text-shadow:0 0 24px rgba(2,16,22,.95),0 0 12px rgba(2,16,22,.9); letter-spacing:1px; }
      .jwp-date { font-size:clamp(10px,1.6vh,15px); letter-spacing:2px; color:#eafcff; margin-top:6px; text-transform:uppercase; text-shadow:0 0 10px rgba(2,16,22,.95); }
      .jwp-greeting { font-size:clamp(9px,1.4vh,13px); letter-spacing:1px; color:#bfeaf5; margin-top:8px; text-shadow:0 0 10px rgba(2,16,22,.95); }
      .jwp-label { font-size:clamp(8px,1.2vh,11px); letter-spacing:2px; color:#57c3da; text-transform:uppercase; margin-bottom:6px; }
      .jwp-lock-row { display:flex; align-items:center; justify-content:space-between; }
      .jwp-scenes-list { display:flex; flex-direction:column; gap:6px; overflow:auto; }
      .jwp-scene { display:flex; align-items:center; gap:10px; padding:clamp(6px,1vh,11px) 12px; min-height:36px; border:1px solid rgba(90,220,255,.18); background:rgba(20,60,74,.18); cursor:pointer; clip-path:polygon(0 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%); animation:jwp-fadeUp .5s ease both; }
      .jwp-content { display:grid; grid-template-columns:1.35fr 1fr 1fr; grid-template-rows:minmax(0,1.15fr) minmax(0,1fr); gap:clamp(8px,1.5vh,16px); min-height:0; }
      .jwp-lights { grid-column:span 2; border:1px solid rgba(90,220,255,.2); background:rgba(6,26,34,.2); padding:clamp(8px,1.2vh,16px) clamp(10px,1.5vw,18px); overflow:auto; }
      .jwp-lights-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:clamp(6px,1vw,12px); }
      .jwp-light { border:1px solid rgba(90,220,255,.2); background:rgba(20,60,74,.15); padding:clamp(6px,1vh,14px) 10px; min-height:44px; display:flex; flex-direction:column; gap:4px; cursor:pointer; clip-path:polygon(10px 0,100% 0,100% 100%,0 100%,0 10px); animation:jwp-fadeUp .5s ease both; -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; touch-action:manipulation; }
      .jwp-security-grid { flex:1; display:grid; grid-template-columns:repeat(3,1fr); grid-auto-rows:1fr; gap:6px; min-height:0; }
      .jwp-keypad-key { border:1px solid rgba(90,220,255,.2); background:rgba(20,60,74,.25); display:flex; align-items:center; justify-content:center; font-family:'Share Tech Mono',monospace; font-size:clamp(14px,2vh,20px); color:#8fe3f4; min-height:32px; }
      .jwp-btn { flex:1; text-align:center; font-size:clamp(9px,1.2vh,11px); letter-spacing:1px; padding:clamp(5px,0.8vh,8px); min-height:32px; display:flex; align-items:center; justify-content:center; border:1px solid rgba(90,220,255,.3); color:#8fe3f4; cursor:pointer; }
      .jwp-btn.jwp-active { border-color:#9dffc4; color:#9dffc4; background:rgba(157,255,196,.06); }
      .jwp-footer { position:relative; flex:none; display:flex; align-items:center; gap:10px; padding:clamp(6px,1vh,12px) clamp(12px,2.5vw,30px); border-top:1px solid rgba(90,220,255,.18); background:rgba(2,10,14,.6); }
      .jwp-nav-item { font-size:clamp(9px,1.2vh,12px); letter-spacing:1px; padding:clamp(5px,0.8vh,7px) clamp(8px,1.4vw,16px); min-height:30px; display:flex; align-items:center; border:1px solid rgba(90,220,255,.3); color:#8fe3f4; text-transform:uppercase; background:rgba(20,60,74,.25); cursor:pointer; clip-path:polygon(8px 0,100% 0,100% 100%,0 100%,0 8px); }
      .jwp-wifi-btn { display:flex; align-items:center; justify-content:center; gap:8px; margin-top:10px; padding:6px; border:1px solid rgba(90,220,255,.2); color:#57c3da; cursor:pointer; }
      .jwp-wifi-btn svg { display:block; }
      .jwp-tesla-icon { display:none; align-items:center; justify-content:center; width:40px; height:36px; margin:-10px -8px; color:#2ff0ff; cursor:pointer; filter:drop-shadow(0 0 6px rgba(47,240,255,.6)); }
      .jwp-tesla-icon.jwp-show { display:inline-flex; }
      .jwp-tesla-modal { position:fixed; inset:0; z-index:100; background:rgba(1,8,12,.88); display:none; align-items:center; justify-content:center; }
      .jwp-tesla-modal.jwp-open { display:flex; }
      .jwp-tesla-modal-box { position:relative; width:min(92vw,1100px); height:min(86vh,720px); border:1px solid rgba(90,220,255,.4); background:linear-gradient(rgba(64,224,255,.045) 1px,transparent 1px) 0 0/100% 34px,linear-gradient(90deg,rgba(64,224,255,.045) 1px,transparent 1px) 0 0/34px 100%,#050f14; box-shadow:0 0 60px rgba(47,240,255,.25); animation:jwp-tesla-in .35s ease-out; }
      .jwp-tesla-modal-body { position:absolute; inset:0; }
      .jwp-tesla-modal-close { position:absolute; z-index:2; top:-18px; right:-18px; width:40px; height:40px; border-radius:50%; background:#0a2530; border:1px solid rgba(90,220,255,.4); color:#eafcff; display:flex; align-items:center; justify-content:center; cursor:pointer; }
      @keyframes jwp-tesla-in { from { opacity:0; transform:scaleY(.04); } 60% { opacity:1; } to { transform:none; } }
      .jwp-wifi-modal { position:fixed; inset:0; z-index:100; background:rgba(1,8,12,.9); display:none; align-items:center; justify-content:center; }
      .jwp-wifi-modal.jwp-open { display:flex; }
      .jwp-wifi-modal-box { position:relative; background:#fff; padding:20px; border:1px solid rgba(90,220,255,.4); box-shadow:0 0 60px rgba(47,240,255,.25); }
      .jwp-wifi-modal-box img { display:block; width:min(60vw,340px); height:min(60vw,340px); object-fit:contain; }
      .jwp-wifi-modal-close { position:absolute; top:-18px; right:-18px; width:36px; height:36px; border-radius:50%; background:#0a2530; border:1px solid rgba(90,220,255,.4); color:#eafcff; display:flex; align-items:center; justify-content:center; font-size:18px; cursor:pointer; }
      .jwp-event-panel { cursor:pointer; }
      .jwp-homework-icon { cursor:pointer; opacity:.25; transition:opacity .2s ease, filter .2s ease; display:flex; align-items:center; }
      .jwp-homework-icon.jwp-active { opacity:1; filter:drop-shadow(0 0 6px rgba(255,204,85,.9)); animation:jwp-homework-pulse 2s ease-in-out infinite; }
      .jwp-homework-icon svg { display:block; }
      @keyframes jwp-homework-pulse { 0%,100% { opacity:1; } 50% { opacity:.55; } }
      .jwp-homework-modal { position:fixed; inset:0; z-index:100; background:rgba(1,8,12,.88); display:none; align-items:center; justify-content:center; }
      .jwp-homework-modal.jwp-open { display:flex; }
      .jwp-homework-modal-box { position:relative; width:min(90vw,700px); max-height:80vh; border:1px solid rgba(90,220,255,.4); background:#050f14; box-shadow:0 0 60px rgba(47,240,255,.2); padding:24px; display:flex; flex-direction:column; gap:16px; overflow-y:auto; }
      .jwp-homework-modal-close { position:absolute; top:-18px; right:-18px; width:36px; height:36px; border-radius:50%; background:#0a2530; border:1px solid rgba(90,220,255,.4); color:#eafcff; display:flex; align-items:center; justify-content:center; font-size:18px; cursor:pointer; z-index:2; }
      .jwp-homework-kid { font-family:'Orbitron',sans-serif; font-size:15px; letter-spacing:2px; color:#eafcff; text-transform:uppercase; margin-bottom:8px; cursor:pointer; display:flex; align-items:center; gap:8px; }
      .jwp-homework-kid:after { content:"grades ▾"; font-family:inherit; font-size:9px; letter-spacing:1px; color:#57c3da; text-transform:none; }
      .jwp-homework-kid.jwp-grades-open:after { content:"grades ▴"; }
      .jwp-homework-item { display:flex; flex-direction:column; gap:2px; padding:8px 10px; margin-bottom:6px; border-left:2px solid rgba(255,204,85,.6); background:rgba(255,204,85,.06); }
      .jwp-homework-item-name { font-size:13px; color:#eafcff; }
      .jwp-homework-item-meta { font-size:11px; color:#8fe3f4; letter-spacing:.5px; }
      .jwp-homework-empty { font-size:12px; color:#57c3da; letter-spacing:1px; }
      .jwp-grades-class { margin:4px 0 10px; }
      .jwp-grades-class-name { font-size:12px; color:#8fe3f4; letter-spacing:.5px; margin-bottom:4px; }
      .jwp-grades-row { display:flex; justify-content:space-between; gap:10px; padding:4px 10px; font-size:12px; color:#eafcff; border-left:2px solid rgba(90,220,255,.3); background:rgba(90,220,255,.04); margin-bottom:2px; }
      .jwp-grades-row-score { color:#57c3da; white-space:nowrap; }
      .jwp-calendar-modal { position:fixed; inset:0; z-index:100; background:rgba(1,8,12,.88); display:none; align-items:center; justify-content:center; }
      .jwp-calendar-modal.jwp-open { display:flex; }
      .jwp-calendar-modal-box { position:relative; width:min(90vw,1100px); height:min(80vh,700px); border:1px solid rgba(90,220,255,.4); background:#050f14; box-shadow:0 0 60px rgba(47,240,255,.2); padding:20px; display:flex; flex-direction:column; gap:14px; }
      .jwp-calendar-modal-close { position:absolute; top:-18px; right:-18px; width:36px; height:36px; border-radius:50%; background:#0a2530; border:1px solid rgba(90,220,255,.4); color:#eafcff; display:flex; align-items:center; justify-content:center; font-size:18px; cursor:pointer; z-index:2; }
      .jwp-calendar-modal-header { flex:none; display:flex; align-items:center; justify-content:space-between; }
      .jwp-calendar-modal-nav { width:34px; height:34px; border-radius:50%; border:1px solid rgba(90,220,255,.4); background:rgba(6,26,34,.85); color:#8fe3f4; display:flex; align-items:center; justify-content:center; font-size:20px; line-height:1; cursor:pointer; }
      .jwp-calendar-modal-nav:active { background:rgba(47,240,255,.2); }
      .jwp-calendar-modal-label { font-family:'Orbitron',sans-serif; font-size:16px; letter-spacing:2px; color:#eafcff; text-transform:uppercase; }
      .jwp-calendar-modal-grid { flex:1; min-height:0; display:grid; grid-template-columns:repeat(7,1fr); grid-template-rows:auto repeat(6,1fr); gap:4px; }
      .jwp-calendar-dow { font-size:11px; letter-spacing:1px; color:#57c3da; text-transform:uppercase; text-align:center; padding-bottom:4px; }
      .jwp-calendar-day { position:relative; display:flex; flex-direction:column; align-items:flex-start; padding:4px 5px; font-size:12px; color:#8fe3f4; border:1px solid rgba(90,220,255,.12); background:rgba(20,60,74,.12); overflow:hidden; }
      .jwp-calendar-day.jwp-empty { border:0; background:transparent; }
      .jwp-calendar-day.jwp-today { border-color:rgba(90,220,255,.6); color:#eafcff; font-weight:700; }
      .jwp-calendar-day.jwp-has-events { background:rgba(47,240,255,.08); }
      .jwp-calendar-day-num { flex:none; }
      .jwp-calendar-day-event { flex:none; width:100%; font-size:10.5px; line-height:1.3; color:#9dffc4; background:rgba(47,240,255,.14); border-radius:2px; padding:2px 4px; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .jwp-calendar-day-more { flex:none; font-size:10px; color:#57c3da; margin-top:1px; }
      .jwp-cam { flex:1; border:1px solid rgba(90,220,255,.2); background:#000; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center; min-height:70px; cursor:pointer; }
      .jwp-cam img, .jwp-cam video, .jwp-cam hui-image { width:100%; height:100%; object-fit:cover; display:block; }
      @media (orientation: portrait) {
        .jwp-body { grid-template-columns:1fr; grid-auto-rows:min-content; overflow-y:auto; }
        .jwp-sidebar { flex-direction:column; }
        .jwp-clockpanel { min-height:160px; }
        .jwp-content { grid-template-columns:1fr 1fr; grid-template-rows:none; grid-auto-rows:min-content; }
        .jwp-lights { grid-column:span 2; }
        .jwp-lights-grid { grid-template-columns:repeat(3,1fr); }
        .jwp-security-grid { grid-auto-rows:38px; }
        .jwp-perimeter-panel, .jwp-security-panel, .jwp-climate-panel, .jwp-media-panel { grid-column:span 1; }
      }
      .jwp-cam-modal { position:fixed; inset:0; z-index:100; background:rgba(1,8,12,.88); display:none; align-items:center; justify-content:center; }
      .jwp-cam-modal.jwp-open { display:flex; }
      .jwp-cam-modal-box { position:relative; width:min(90vw,1100px); height:min(80vh,700px); border:1px solid rgba(90,220,255,.4); background:#000; box-shadow:0 0 60px rgba(47,240,255,.2); }
      .jwp-cam-modal-box img, .jwp-cam-modal-box video, .jwp-cam-modal-box hui-image { width:100%; height:100%; object-fit:contain; background:#000; display:block; }
      .jwp-cam-modal-img { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; background:#000; overflow:hidden; }
      .jwp-cam-modal-close { position:absolute; top:-18px; right:-18px; width:36px; height:36px; border-radius:50%; background:#0a2530; border:1px solid rgba(90,220,255,.4); color:#eafcff; display:flex; align-items:center; justify-content:center; font-size:18px; cursor:pointer; }
      .jwp-cam-modal-arrow { position:absolute; top:50%; transform:translateY(-50%); width:44px; height:44px; border-radius:50%; border:1px solid rgba(90,220,255,.4); background:rgba(6,26,34,.85); color:#8fe3f4; display:flex; align-items:center; justify-content:center; font-size:24px; line-height:1; cursor:pointer; z-index:2; }
      .jwp-cam-modal-arrow:active { background:rgba(47,240,255,.2); }
      .jwp-cam-modal-prev { left:12px; }
      .jwp-cam-modal-next { right:12px; }
      .jwp-cam-modal-name { position:absolute; top:12px; left:12px; font-family:'Share Tech Mono',monospace; font-size:12px; color:#9dffc4; letter-spacing:2px; text-shadow:0 0 8px rgba(0,0,0,.9); }
      .jwp-media-panel { position:relative; overflow:hidden; }
      .jwp-tabs { display:flex; gap:6px; margin-bottom:8px; flex:none; }
      .jwp-tab { font-size:clamp(9px,1.2vh,11px); letter-spacing:2px; text-transform:uppercase; color:#4fb8cf; padding:4px 10px; border:1px solid rgba(90,220,255,.18); cursor:pointer; }
      .jwp-tab.jwp-tab-active { color:#eafcff; border-color:rgba(90,220,255,.5); background:rgba(47,240,255,.08); }
      .jwp-weather-body { position:relative; flex:1; min-height:0; overflow:auto; }
      .jwp-weather-forecast { display:flex; gap:5px; margin-top:10px; overflow-x:auto; }
      .jwp-weather-day { flex:0 0 auto; min-width:56px; text-align:center; border:1px solid rgba(90,220,255,.16); background:rgba(20,60,74,.15); padding:8px 3px; }
      .jwp-weather-day svg { display:block; margin:5px auto; }
      .jwp-media-body { position:relative; flex:1; min-height:0; }
      @keyframes jwp-eq { 0%,100%{transform:scaleY(.25);} 50%{transform:scaleY(1);} }
      .jwp-media-art { position:absolute; inset:0; background-size:cover; background-position:center; opacity:.28; filter:saturate(1.2); pointer-events:none; }
      .jwp-media-art::after { content:""; position:absolute; inset:0; background:linear-gradient(90deg,rgba(2,10,14,.92) 0%,rgba(2,10,14,.72) 55%,rgba(2,10,14,.5) 100%); }
      .jwp-media-inner { position:relative; z-index:1; display:flex; flex-direction:column; justify-content:space-between; gap:clamp(4px,.8vh,10px); height:100%; box-sizing:border-box; padding:clamp(6px,1vh,10px) clamp(8px,1vw,12px); }
      .jwp-media-head { display:flex; align-items:center; gap:clamp(10px,1.4vw,16px); min-width:0; }
      .jwp-media-cover { flex:none; width:clamp(56px,11vh,96px); height:clamp(56px,11vh,96px); background:radial-gradient(circle at 35% 30%,#0a7f9c,#04222b) center/cover; border:1px solid rgba(90,220,255,.35); box-shadow:0 0 18px rgba(47,240,255,.18); clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px); display:flex; align-items:center; justify-content:center; color:#9dffc4; }
      .jwp-media-cover svg { width:42%; height:42%; }
      .jwp-media-meta { min-width:0; flex:1; display:flex; flex-direction:column; gap:2px; }
      .jwp-media-source { display:flex; align-items:center; gap:8px; font-family:'Share Tech Mono',monospace; font-size:clamp(9px,1.2vh,11px); letter-spacing:2px; text-transform:uppercase; color:#57c3da; white-space:nowrap; overflow:hidden; }
      .jwp-media-source b { font-weight:400; color:#9dffc4; }
      .jwp-media-source.jwp-paused b { color:#ffc46b; }
      .jwp-media-eq { display:inline-flex; align-items:flex-end; gap:2px; height:10px; flex:none; }
      .jwp-media-eq i { width:2px; height:100%; background:#9dffc4; transform-origin:bottom; animation:jwp-eq .9s ease-in-out infinite; }
      .jwp-media-eq i:nth-child(2) { animation-delay:-.3s; } .jwp-media-eq i:nth-child(3) { animation-delay:-.6s; } .jwp-media-eq i:nth-child(4) { animation-delay:-.15s; }
      .jwp-paused .jwp-media-eq i { animation:none; transform:scaleY(.3); background:#ffc46b; }
      .jwp-media-title { font-size:clamp(14px,2.2vh,19px); font-weight:600; color:#eafcff; letter-spacing:.3px; line-height:1.15; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; text-shadow:0 0 12px rgba(47,240,255,.25); }
      .jwp-media-sub { font-size:clamp(11px,1.6vh,14px); color:#7fd3e6; letter-spacing:.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .jwp-media-row { display:flex; align-items:center; gap:10px; }
      .jwp-media-time { font-family:'Share Tech Mono',monospace; font-size:clamp(10px,1.3vh,12px); color:#57c3da; min-width:36px; }
      .jwp-media-time:last-child { text-align:right; }
      .jwp-media-bar { flex:1; min-width:0; box-sizing:content-box; height:3px; background:rgba(90,220,255,.16); position:relative; padding:9px 0; background-clip:content-box; border-radius:2px; }
      .jwp-media-fill { position:absolute; top:9px; bottom:9px; left:0; right:100%; background:linear-gradient(90deg,#2ff0ff,#9dffc4); box-shadow:0 0 8px rgba(90,220,255,.6); border-radius:2px; }
      .jwp-media-progress::after { content:""; position:absolute; right:-5px; top:50%; width:9px; height:9px; margin-top:-4.5px; border-radius:50%; background:#eafcff; box-shadow:0 0 10px #2ff0ff; }
            .jwp-media-transport { display:flex; align-items:center; justify-content:space-between; max-width:340px; width:100%; margin:0 auto; }
      .jwp-media-btn { width:clamp(32px,5vh,40px); height:clamp(32px,5vh,40px); display:flex; align-items:center; justify-content:center; color:#8fe3f4; cursor:pointer; border-radius:50%; flex:none; -webkit-tap-highlight-color:transparent; transition:background .15s, color .15s; }
      .jwp-media-btn:active { background:rgba(47,240,255,.18); color:#eafcff; }
      .jwp-media-btn svg { width:58%; height:58%; fill:currentColor; }
      .jwp-media-btn.jwp-dim { color:#3f6b78; }
      .jwp-media-btn.jwp-on { color:#9dffc4; filter:drop-shadow(0 0 5px rgba(157,255,196,.7)); }
      .jwp-media-btn.jwp-main { width:clamp(40px,6.4vh,52px); height:clamp(40px,6.4vh,52px); color:#eafcff; border:1px solid rgba(90,220,255,.6); background:rgba(47,240,255,.1); box-shadow:0 0 16px rgba(47,240,255,.3), inset 0 0 10px rgba(47,240,255,.15); }
      .jwp-media-vol { display:flex; align-items:center; gap:6px; margin-left:-6px; }
      .jwp-media-vol .jwp-media-btn { width:26px; height:26px; }
      .jwp-media-vol .jwp-media-btn svg { width:70%; height:70%; }
      .jwp-media-empty { height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:#3f6b78; font-family:'Share Tech Mono',monospace; font-size:11px; letter-spacing:3px; }
      .jwp-media-empty svg { width:34px; height:34px; fill:currentColor; }
      .jwp-q-banner { position:fixed; top:14px; left:50%; transform:translate(-50%,-140%); z-index:10050; max-width:min(720px,92vw); padding:12px 22px 12px 18px; border:1px solid rgba(255,196,64,.75); border-radius:10px; background:rgba(28,18,0,.92); box-shadow:0 0 26px rgba(255,176,32,.35), inset 0 0 14px rgba(255,176,32,.12); color:#ffe9b0; cursor:pointer; opacity:0; transition:transform .45s cubic-bezier(.22,.61,.36,1), opacity .35s; pointer-events:none; }
      .jwp-q-banner.jwp-q-on { transform:translate(-50%,0); opacity:1; pointer-events:auto; }
      .jwp-q-head { font-family:'Orbitron',sans-serif; font-size:12px; letter-spacing:4px; color:#ffc440; text-shadow:0 0 10px rgba(255,196,64,.8); animation:jwp-blink 2.4s ease-in-out infinite; }
      .jwp-q-text { margin-top:4px; font-family:'Rajdhani',sans-serif; font-size:19px; font-weight:600; line-height:1.25; max-height:3.8em; overflow:hidden; }
      .jwp-q-dismiss { position:absolute; right:8px; top:8px; width:44px; height:44px; border:0; border-radius:8px; background:#302819; color:#ffd878; font-size:28px; cursor:pointer; }
      .jwp-q-head, .jwp-q-text { padding-right:42px; }
      .jwp-q-hint { margin-top:4px; font-family:'Share Tech Mono',monospace; font-size:11px; letter-spacing:1px; color:#c9a24a; }
    </style>
    <div class="jwp-root">
      <div class="jwp-q-banner" role="button">
        <div class="jwp-q-head">WAITING FOR YOU</div>
        <button class="jwp-q-dismiss" type="button" aria-label="Dismiss request" title="Dismiss request">&times;</button>
        <div class="jwp-q-text" dir="auto"></div>
        <div class="jwp-q-hint"></div>
      </div>
      <div class="jwp-plan-bg"></div>
      <div class="jwp-stage">
        <div class="jwp-grid-overlay"></div>
        <div class="jwp-vignette"></div>
        <div class="jwp-scan"></div>
        <div class="jwp-header">
          <div style="display:flex; align-items:baseline;">
            <span class="jwp-title"></span><span class="jwp-subtitle"></span>
          </div>
          <div class="jwp-status">
            <span>NET <span class="jwp-ok">SECURE</span></span>
            <span class="jwp-devices"></span>
            <span class="jwp-tesla-icon" title="Tesla" role="button" aria-label="Tesla">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 5.362l2.475-3.026s4.245.09 8.471 2.054c-1.082 1.636-3.231 2.438-3.231 2.438-.146-1.439-1.154-1.79-4.354-1.79L12 24 8.619 5.034c-3.18 0-4.188.354-4.335 1.792 0 0-2.146-.795-3.229-2.43C5.28 2.431 9.525 2.34 9.525 2.34L12 5.362zm0-3.899c3.415-.03 7.326.528 11.328 2.28.535-.968.672-1.395.672-1.395C19.625.612 15.528.015 12 0 8.472.015 4.375.61 0 2.349c0 0 .195.525.672 1.396C4.674 1.989 8.585 1.435 12 1.46z"/></svg>
            </span>
            <span class="jwp-homework-icon" title="Homework">
              <svg width="18" height="14" viewBox="0 0 24 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="1" y="1" width="22" height="16" rx="1.5" stroke="#ffcc55" stroke-width="1.6"/>
                <path d="M2 2.5L12 11L22 2.5" stroke="#ffcc55" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="jwp-clockmini"></span>
          </div>
        </div>
        <div class="jwp-body">
          <div class="jwp-sidebar">
            <div class="jwp-clockpanel">
              <div class="jwp-asst-viz"><div class="jwp-asst-line"></div><div class="jwp-asst-label"></div></div>
              <div class="jwp-clockpanel-inner">
                <div class="jwp-clock"></div>
                <div class="jwp-date"></div>
                <div class="jwp-greeting"></div>
              </div>
            </div>
            <div class="jwp-panel jwp-event-panel"></div>
            <div class="jwp-panel jwp-lock-panel"></div>
            <div class="jwp-panel" style="flex:1; display:flex; flex-direction:column; min-height:0;">
              <div class="jwp-label">Quick Scenes</div>
              <div class="jwp-scenes-list"></div>
            </div>
          </div>
          <div class="jwp-content">
            <div class="jwp-lights">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <span style="font-size:12px; letter-spacing:3px; color:#8fe3f4; text-transform:uppercase;">Lighting</span>
                <span class="jwp-lights-count" style="font-family:'Share Tech Mono',monospace; font-size:11px; color:#57c3da;"></span>
              </div>
              <div class="jwp-lights-grid"></div>
            </div>
            <div class="jwp-panel jwp-climate-panel" style="display:flex; flex-direction:column;">
              <div class="jwp-label">Climate</div>
              <div class="jwp-climate-list" style="display:flex; flex-direction:column; gap:12px; flex:1;"></div>
              <div class="jwp-wifi-btn">
                <svg width="18" height="14" viewBox="0 0 18 14"><rect x="0" y="0" width="1.5" height="14" fill="#57c3da"/><rect x="3" y="0" width="1" height="14" fill="#57c3da"/><rect x="5.5" y="0" width="2" height="14" fill="#57c3da"/><rect x="9" y="0" width="1" height="14" fill="#57c3da"/><rect x="11.5" y="0" width="1.5" height="14" fill="#57c3da"/><rect x="14.5" y="0" width="1" height="14" fill="#57c3da"/><rect x="16.5" y="0" width="1.5" height="14" fill="#57c3da"/></svg>
                <span style="font-size:11px; letter-spacing:2px; text-transform:uppercase;">Guest WiFi</span>
              </div>
            </div>
            <div class="jwp-panel jwp-media-panel" style="display:flex; flex-direction:column;">
              <div class="jwp-tabs">
                <span class="jwp-tab" data-tab="media">Now Playing</span>
                <span class="jwp-tab" data-tab="weather">Weather</span>
              </div>
              <div class="jwp-media-body"></div>
              <div class="jwp-weather-body" style="display:none;"></div>
            </div>
            <div class="jwp-panel jwp-security-panel" style="display:flex; flex-direction:column; min-height:0; overflow:hidden;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <div class="jwp-label jwp-alarm-state">Security</div>
                <div class="jwp-code-display" style="font-family:'Share Tech Mono',monospace; font-size:14px; letter-spacing:4px; color:#57c3da; min-height:16px;"></div>
              </div>
              <div class="jwp-alarm-blocked" style="font-size:10px; color:#ffcc55; letter-spacing:1px; margin-bottom:6px; display:none;"></div>
              <div class="jwp-security-grid"></div>
              <div style="margin-top:12px; display:flex; gap:8px;" class="jwp-alarm-buttons"></div>
            </div>
            <div class="jwp-panel jwp-perimeter-panel" style="display:flex; flex-direction:column;">
              <div class="jwp-label">Perimeter</div>
              <div class="jwp-cam"></div>
              <div style="display:flex; gap:8px; margin-top:12px;" class="jwp-perimeter-tiles"></div>
            </div>
          </div>
        </div>
        <div class="jwp-footer">
          <span style="font-family:'Share Tech Mono',monospace; color:#2ff0ff; animation:jwp-blink 1.4s infinite;">▌</span>
          <span class="jwp-typed" style="font-family:'Share Tech Mono',monospace; font-size:12px; letter-spacing:2px; color:#8fe3f4;"></span>
          <div style="flex:1;"></div>
          <div class="jwp-nav" style="display:flex; gap:10px;"></div>
        </div>
      </div>
      <div class="jwp-plan-scanline"></div>
      <div class="jwp-asst-dock">
        <div class="jwp-asst-dock-line"></div>
        <div class="jwp-asst-dock-meta"><span class="jwp-asst-dock-label">OMARCHY</span><span class="jwp-asst-action"></span></div>
      </div>
      <div class="jwp-cam-modal">
        <div class="jwp-cam-modal-box">
          <span class="jwp-cam-modal-name"></span>
          <div class="jwp-cam-modal-img"></div>
          <span class="jwp-cam-modal-close">✕</span>
          <span class="jwp-cam-modal-arrow jwp-cam-modal-prev">‹</span>
          <span class="jwp-cam-modal-arrow jwp-cam-modal-next">›</span>
        </div>
      </div>
      <div class="jwp-tesla-modal">
        <div class="jwp-tesla-modal-box">
          <div class="jwp-tesla-modal-body"></div>
          <span class="jwp-tesla-modal-close">✕</span>
        </div>
      </div>
      <div class="jwp-wifi-modal">
        <div class="jwp-wifi-modal-box">
          <img class="jwp-wifi-modal-img">
          <span class="jwp-wifi-modal-close">✕</span>
        </div>
      </div>
      <div class="jwp-calendar-modal">
        <div class="jwp-calendar-modal-box">
          <span class="jwp-calendar-modal-close">✕</span>
          <div class="jwp-calendar-modal-header">
            <span class="jwp-calendar-modal-nav jwp-calendar-modal-prev">‹</span>
            <span class="jwp-calendar-modal-label"></span>
            <span class="jwp-calendar-modal-nav jwp-calendar-modal-next">›</span>
          </div>
          <div class="jwp-calendar-modal-grid"></div>
        </div>
      </div>
      <div class="jwp-homework-modal">
        <div class="jwp-homework-modal-box">
          <span class="jwp-homework-modal-close">✕</span>
          <div class="jwp-homework-modal-body"></div>
        </div>
      </div>
    </div>`;

    this._els = {
      title: this.querySelector(".jwp-title"),
      subtitle: this.querySelector(".jwp-subtitle"),
      devices: this.querySelector(".jwp-devices"),
      clockmini: this.querySelector(".jwp-clockmini"),
      clock: this.querySelector(".jwp-clock"),
      date: this.querySelector(".jwp-date"),
      greeting: this.querySelector(".jwp-greeting"),
      eventPanel: this.querySelector(".jwp-event-panel"),
      lockPanel: this.querySelector(".jwp-lock-panel"),
      scenesList: this.querySelector(".jwp-scenes-list"),
      lightsGrid: this.querySelector(".jwp-lights-grid"),
      lightsCount: this.querySelector(".jwp-lights-count"),
      climateList: this.querySelector(".jwp-climate-list"),
      mediaBody: this.querySelector(".jwp-media-body"),
      weatherBody: this.querySelector(".jwp-weather-body"),
      tabs: this.querySelectorAll(".jwp-tab"),
      alarmState: this.querySelector(".jwp-alarm-state"),
      securityPanel: this.querySelector(".jwp-security-panel"),
      securityGrid: this.querySelector(".jwp-security-grid"),
      alarmButtons: this.querySelector(".jwp-alarm-buttons"),
      codeDisplay: this.querySelector(".jwp-code-display"),
      alarmBlocked: this.querySelector(".jwp-alarm-blocked"),
      cam: this.querySelector(".jwp-cam"),
      perimeterTiles: this.querySelector(".jwp-perimeter-tiles"),
      typed: this.querySelector(".jwp-typed"),
      nav: this.querySelector(".jwp-nav"),
      camModal: this.querySelector(".jwp-cam-modal"),
      camModalImg: this.querySelector(".jwp-cam-modal-img"),
      camModalName: this.querySelector(".jwp-cam-modal-name"),
      camModalClose: this.querySelector(".jwp-cam-modal-close"),
      camModalPrev: this.querySelector(".jwp-cam-modal-prev"),
      camModalNext: this.querySelector(".jwp-cam-modal-next"),
      teslaIcon: this.querySelector(".jwp-tesla-icon"),
      teslaModal: this.querySelector(".jwp-tesla-modal"),
      teslaModalBody: this.querySelector(".jwp-tesla-modal-body"),
      teslaModalClose: this.querySelector(".jwp-tesla-modal-close"),
      wifiBtn: this.querySelector(".jwp-wifi-btn"),
      wifiModal: this.querySelector(".jwp-wifi-modal"),
      wifiModalImg: this.querySelector(".jwp-wifi-modal-img"),
      wifiModalClose: this.querySelector(".jwp-wifi-modal-close"),
      calendarModal: this.querySelector(".jwp-calendar-modal"),
      calendarModalClose: this.querySelector(".jwp-calendar-modal-close"),
      calendarModalPrev: this.querySelector(".jwp-calendar-modal-prev"),
      calendarModalNext: this.querySelector(".jwp-calendar-modal-next"),
      calendarModalLabel: this.querySelector(".jwp-calendar-modal-label"),
      calendarModalGrid: this.querySelector(".jwp-calendar-modal-grid"),
      homeworkIcon: this.querySelector(".jwp-homework-icon"),
      homeworkModal: this.querySelector(".jwp-homework-modal"),
      homeworkModalClose: this.querySelector(".jwp-homework-modal-close"),
      homeworkModalBody: this.querySelector(".jwp-homework-modal-body"),
      clockpanel: this.querySelector(".jwp-clockpanel"),
      asstViz: this.querySelector(".jwp-asst-viz"),
      asstLine: this.querySelector(".jwp-asst-line"),
      asstLabel: this.querySelector(".jwp-asst-label"),
      root: this.querySelector(".jwp-root"),
      planBg: this.querySelector(".jwp-plan-bg"),
      asstDockLine: this.querySelector(".jwp-asst-dock-line"),
      asstDockLabel: this.querySelector(".jwp-asst-dock-label"),
      asstAction: this.querySelector(".jwp-asst-action"),
      qBanner: this.querySelector(".jwp-q-banner"),
      qText: this.querySelector(".jwp-q-text"),
      qHint: this.querySelector(".jwp-q-hint"),
    };
    this._els.qBanner.addEventListener("click", () => this._qTap());
    this.querySelector(".jwp-q-dismiss").addEventListener("click", (event) => {
      event.stopPropagation();
      this._qDismiss();
    });
    this._qRender();

    this._initPlanCard();

    this._els.teslaIcon.classList.toggle("jwp-show", !!this._config.tesla);
    this._els.teslaIcon.addEventListener("click", () => this._openTesla());
    this._els.teslaModalClose.addEventListener("click", () => this._closeTesla());
    this._els.teslaModal.addEventListener("click", (ev) => {
      if (ev.target === this._els.teslaModal) this._closeTesla();
    });
    for (const ev of ["pointerdown", "input", "keydown"]) {
      this._els.teslaModal.addEventListener(ev, () => this._teslaIdle());
    }
    this._els.wifiBtn.addEventListener("click", () => {
      if (!this._config.wifi_qr || !this._hass) return;
      const s = this._hass.states[this._config.wifi_qr];
      if (s && s.attributes.entity_picture) {
        this._els.wifiModalImg.src = s.attributes.entity_picture;
        this._els.wifiModal.classList.add("jwp-open");
      }
    });
    this._els.wifiModalClose.addEventListener("click", () => {
      this._els.wifiModal.classList.remove("jwp-open");
    });
    this._els.wifiModal.addEventListener("click", (ev) => {
      if (ev.target === this._els.wifiModal) this._els.wifiModal.classList.remove("jwp-open");
    });

    this._els.eventPanel.addEventListener("click", () => {
      if (!this._config.calendar) return;
      const now = new Date();
      this._calendarViewYear = now.getFullYear();
      this._calendarViewMonth = now.getMonth();
      this._els.calendarModal.classList.add("jwp-open");
      this._loadCalendarMonth();
    });
    this._els.calendarModalClose.addEventListener("click", () => {
      this._els.calendarModal.classList.remove("jwp-open");
    });
    this._els.calendarModal.addEventListener("click", (ev) => {
      if (ev.target === this._els.calendarModal) this._els.calendarModal.classList.remove("jwp-open");
    });
    this._els.calendarModalPrev.addEventListener("click", () => {
      this._calendarViewMonth--;
      if (this._calendarViewMonth < 0) { this._calendarViewMonth = 11; this._calendarViewYear--; }
      this._loadCalendarMonth();
    });
    this._els.calendarModalNext.addEventListener("click", () => {
      this._calendarViewMonth++;
      if (this._calendarViewMonth > 11) { this._calendarViewMonth = 0; this._calendarViewYear++; }
      this._loadCalendarMonth();
    });

    this._els.homeworkIcon.addEventListener("click", () => {
      this._renderHomeworkModal();
      this._els.homeworkModal.classList.add("jwp-open");
      // Mark whatever's currently outstanding as seen — icon goes dark until
      // the underlying set of outstanding items actually changes (new/removed
      // assignment), not just on the next poll re-confirming the same ones.
      const students = this._hass?.states["sensor.hac_homework"]?.attributes?.students || {};
      const sig = this._homeworkSignature(students);
      if (sig) localStorage.setItem("jwp-homework-seen", sig);
      this._els.homeworkIcon.classList.remove("jwp-active");
    });
    this._els.homeworkModalClose.addEventListener("click", () => {
      this._els.homeworkModal.classList.remove("jwp-open");
    });
    this._els.homeworkModal.addEventListener("click", (ev) => {
      if (ev.target === this._els.homeworkModal) this._els.homeworkModal.classList.remove("jwp-open");
    });

    this._els.tabs.forEach((el) => {
      el.addEventListener("click", () => {
        this._mediaTab = el.getAttribute("data-tab");
        this._renderTabs();
      });
    });

    this._activeCamera = this._config.camera || (this._config.cameras[0] && this._config.cameras[0].entity) || null;
    this._els.cam.addEventListener("click", () => {
      this._els.camModal.classList.add("jwp-open");
      this._renderCamModal();
    });
    this._els.camModalClose.addEventListener("click", () => {
      this._els.camModal.classList.remove("jwp-open");
      this._unmountCamView(this._els.camModalImg);
    });
    this._els.camModal.addEventListener("click", (ev) => {
      if (ev.target === this._els.camModal) {
        this._els.camModal.classList.remove("jwp-open");
        this._unmountCamView(this._els.camModalImg);
      }
    });
    const switchCamera = (dir) => (ev) => {
      ev.stopPropagation();
      const cams = this._config.cameras;
      if (cams.length < 2) return;
      const idx = cams.findIndex((c) => c.entity === this._activeCamera);
      this._activeCamera = cams[(idx + dir + cams.length) % cams.length].entity;
      this._renderCamModal();
      this._renderCamPreview();
    };
    this._els.camModalPrev.addEventListener("click", switchCamera(-1));
    this._els.camModalNext.addEventListener("click", switchCamera(1));

    this._els.title.textContent = this._config.title;
    this._els.subtitle.textContent = this._config.subtitle;
    this._code = "";
    this._els.securityGrid.innerHTML = ["1","2","3","4","5","6","7","8","9","*","0","#"]
      .map((k) => `<div class="jwp-keypad-key" data-key="${k}" style="cursor:pointer;">${k}</div>`).join("");
    this._els.securityGrid.querySelectorAll(".jwp-keypad-key").forEach((el) => {
      el.addEventListener("click", () => {
        const key = el.getAttribute("data-key");
        if (key === "*") {
          this._code = "";
        } else if (key === "#") {
          if (this._hass && this._config.alarm && this._code) {
            this._hass.callService("alarm_control_panel", "alarm_disarm", {
              entity_id: this._config.alarm,
              code: this._code,
            });
          }
          this._code = "";
        } else {
          this._code = (this._code + key).slice(0, 8);
        }
        this._els.codeDisplay.textContent = "•".repeat(this._code.length);
      });
    });
    this._els.nav.innerHTML = this._config.nav
      .map((n, i) => `<span class="jwp-nav-item" data-idx="${i}">${n.name || n}</span>`).join("");
    this._els.nav.querySelectorAll(".jwp-nav-item").forEach((el) => {
      el.addEventListener("click", () => {
        const n = this._config.nav[Number(el.getAttribute("data-idx"))];
        if (!n) return;
        if (n.assist && this._hass) {
          this._hass.callService("assist_satellite", "start_conversation", {
            entity_id: n.assist,
            start_message: "How can I help?",
          });
        }
        if (n.path) {
          history.pushState(null, "", n.path);
          window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        } else if (n.url) {
          window.location.href = n.url;
        } else if (n.button && this._hass) {
          this._hass.callService("button", "press", { entity_id: n.button });
        } else if (n.script && this._hass) {
          this._hass.callService("script", "turn_on", { entity_id: n.script });
        }
      });
    });

    this._tick();
    this._tickTimer = setInterval(() => this._tick(), 1000);
    this._startTyping();
  }

  // HA's own <hui-image> (the element the built-in picture cards use) handles
  // HLS/WebRTC. It lives in a lazily-loaded chunk, so wait for it to register
  // rather than giving up after a fixed timeout.
  _ensureLiveCam() {
    if (customElements.get("hui-image")) return Promise.resolve(true);
    if (this._liveCamPending) return this._liveCamPending;
    this._liveCamPending = (async () => {
      try {
        if (window.loadCardHelpers) {
          const helpers = await window.loadCardHelpers();
          const probe = this._activeCamera ||
            (this._config.cameras[0] && this._config.cameras[0].entity) ||
            this._config.camera;
          // Creating a picture card pulls hui-image into the bundle.
          if (probe) helpers.createCardElement({ type: "picture-entity", entity: probe });
        }
      } catch (e) {
        /* fall through to the wait loop; another card may still define it */
      }
      for (let i = 0; i < 40; i++) {
        if (customElements.get("hui-image")) return true;
        await new Promise((r) => setTimeout(r, 500));
      }
      return false;
    })();
    // Do not cache a negative result - allow a later mount to retry.
    this._liveCamPending.then((ok) => { if (!ok) this._liveCamPending = null; });
    return this._liveCamPending;
  }

  // hui-image and the stream players live in shadow DOM, so page CSS cannot
  // reach them. Inject a stylesheet into each root to fill the box.
  _styleCamElement(el, fit) {
    const inject = (root) => {
      if (!root || root._jwpStyled) return;
      root._jwpStyled = true;
      const st = document.createElement("style");
      st.textContent = `:host{display:block;width:100%;height:100%;}
        img,video,ha-camera-stream,ha-hls-player,ha-web-rtc-player
        {width:100%!important;height:100%!important;object-fit:${fit}!important;}`;
      root.appendChild(st);
    };
    inject(el.shadowRoot);
    const stream = el.shadowRoot && el.shadowRoot.querySelector("ha-camera-stream");
    if (!stream) return;
    inject(stream.shadowRoot);
    const player = stream.shadowRoot &&
      stream.shadowRoot.querySelector("ha-hls-player, ha-web-rtc-player");
    if (player) inject(player.shadowRoot);
  }

  _findCamVideo(el) {
    const stream = el.shadowRoot && el.shadowRoot.querySelector("ha-camera-stream");
    if (!stream || !stream.shadowRoot) return null;
    const player = stream.shadowRoot.querySelector("ha-hls-player, ha-web-rtc-player");
    if (!player || !player.shadowRoot) return null;
    return player.shadowRoot.querySelector("video");
  }

  _setCamBadge(container, text) {
    const badge = container.querySelector(".jwp-cam-badge");
    if (badge && badge.textContent !== text) badge.textContent = text;
  }

  // TEMPORARY diagnostics: report what the tablet is actually doing into the HA
  // log (logger "jwp.diag"), since the flicker cannot be observed server-side.
  _diagInit() {
    if (this._diag) return;
    this._diag = { mounts: 0, unmounts: 0, ev: {}, started: Date.now() };
  }

  _diagWatchVideo(v) {
    if (!v || v._jwpDiag) return;
    v._jwpDiag = true;
    ["loadstart", "playing", "waiting", "stalled", "emptied", "error", "pause", "ended", "canplay", "suspend", "abort"]
      .forEach((name) => v.addEventListener(name, () => {
        this._diag.ev[name] = (this._diag.ev[name] || 0) + 1;
      }));
  }

  _diagStart() {
    if (this._diagTimer) return;
    let n = 0;
    this._diagTimer = setInterval(() => {
      const c = this._els && this._els.cam;
      const el = c && c._jwpCamEl;
      const v = el ? this._findCamVideo(el) : null;
      const d = this._diag;
      const parts = [
        "mounts=" + d.mounts,
        "unmounts=" + d.unmounts,
        "mode=" + (c && c._jwpPoll ? "poll" : el ? "live" : "none"),
        "attached=" + (el ? el.isConnected : "-"),
        "canvas=" + (c && c._jwpCanvas ? "y" : "n"),
        "video=" + (v ? "y" : "n"),
      ];
      if (v) {
        parts.push("rs=" + v.readyState, "t=" + v.currentTime.toFixed(1),
          "paused=" + v.paused, "w=" + v.videoWidth, "op=" + (v.style.opacity || "1"),
          "buf=" + (v.buffered.length ? (v.buffered.end(v.buffered.length - 1) - v.currentTime).toFixed(1) : "0"));
      }
      const eid = this._activeCamera;
      const st = eid && this._hass && this._hass.states[eid];
      parts.push(
        "pollImg=" + (c && c._jwpPoll && c._jwpPoll.el ? "y" : "n"),
        "pollBusy=" + (c && c._jwpPoll ? c._jwpPoll.busy : "-"),
        "pic=" + (st && st.attributes.entity_picture ? "y" : "n"),
        "elOpacity=" + (el ? el.style.opacity : "-")
      );
      parts.push("ev=" + JSON.stringify(d.ev));
      if (this._hass) {
        this._hass.callService("system_log", "write", {
          message: "JWPDIAG " + parts.join(" "),
          level: "warning",
          logger: "jwp.diag",
        });
      }
      if (++n >= 10) { clearInterval(this._diagTimer); this._diagTimer = null; }
    }, 10000);
  }

  _mountCamView(container, eid, fit, overlayHtml) {
    if (container._jwpCamEntity === eid) return;
    this._diagInit();
    this._diag.mounts++;
    this._diagStart();
    this._unmountCamView(container);
    container._jwpCamEntity = eid;
    container.innerHTML = overlayHtml || "";

    const s = this._hass && this._hass.states[eid];
    // CameraEntityFeature.STREAM === 2. Stream cameras have no cheap still
    // image (every snapshot is an RTSP keyframe grab), so never poll them.
    const canStream = !!(s && (Number(s.attributes.supported_features) & 2));

    if (!canStream) {
      this._startPolling(container, eid);
      this._setCamBadge(container, "● SNAP");
    }

    // A camera with no stream support is already covered by the polling loop
    // above. Mounting hui-image on top of it would open a second connection to
    // the same camera and, being opaque and higher in the stack, hide the very
    // snapshot the SNAP badge is promising.
    if (!canStream) return;

    this._ensureLiveCam().then((ok) => {
      if (container._jwpCamEntity !== eid) return;
      if (!ok) {
        // hui-image never showed up - poll as a last resort, even for streams.
        if (!container._jwpPoll) {
          this._startPolling(container, eid);
          this._setCamBadge(container, "● SNAP");
        }
        return;
      }
      this._spawnLivePlayer(container, eid, fit);
    });
  }

  // How long to sit on the snapshot fallback before trying live again. A
  // WebRTC/HLS negotiation that never completes leaves a permanently dead
  // <video> in the DOM - waiting longer on the same element never helps,
  // since nothing retries the negotiation itself - so tear it down and spawn
  // a fresh one periodically instead of giving up forever.
  static LIVE_RETRY_MS = 90000;

  _spawnLivePlayer(container, eid, fit) {
    const el = document.createElement("hui-image");
    el.hass = this._hass;
    el.cameraImage = eid;
    el.cameraView = "live";
    el.fitMode = fit;
    el.style.cssText = "position:absolute; inset:0; display:block; width:100%; height:100%; z-index:1;";
    // On a reconnect the canvas still holds the last good frame; keep the new
    // player invisible until it has real frames instead of painting black.
    if (container._jwpCanvas) el.style.opacity = "0";
    container.insertBefore(el, container.firstChild);
    container._jwpCamEl = el;

    const started = Date.now();
    let fellBack = false;
    el._jwpWatch = setInterval(() => {
      if (container._jwpCamEntity !== eid) {
        clearInterval(el._jwpWatch);
        return;
      }
      this._styleCamElement(el, fit);
      const v = this._findCamVideo(el);
      // Attach diagnostics as soon as the video exists, not only once it
      // becomes ready - otherwise a stall that never reaches readyState 2
      // never gets its events recorded.
      if (v) this._diagWatchVideo(v);
      if (!v || v.readyState < 2) {
        // Stream is not producing frames. After 20s give up waiting and put a
        // polled still image underneath so the tile is not just black.
        if (Date.now() - started > 20000 && !fellBack) {
          fellBack = true;
          // A leftover freeze-frame canvas would sit on top of the snapshots.
          if (container._jwpCanvas) {
            container._jwpCanvas.remove();
            container._jwpCanvas = null;
          }
          if (!container._jwpPoll) this._startPolling(container, eid);
          this._setCamBadge(container, "● SNAP");
          // The dead player sits above the polled still (z-index 1 vs 0) and
          // paints solid black, so it has to be hidden or the fallback is
          // invisible.
          el.style.opacity = "0";
          container._jwpLiveRetryTimer = setTimeout(() => {
            container._jwpLiveRetryTimer = null;
            if (container._jwpCamEntity !== eid) return;
            clearInterval(el._jwpWatch);
            el.remove();
            if (container._jwpCamEl === el) container._jwpCamEl = null;
            this._spawnLivePlayer(container, eid, fit);
          }, JarvisWallPanel.LIVE_RETRY_MS);
        }
        return;
      }
      clearInterval(el._jwpWatch);
      el._jwpWatch = null;
      el.style.opacity = "1";
      this._stopPolling(container);
      this._setCamBadge(container, "● LIVE");
      this._attachFreezeFrame(container, v, fit);
      this._watchLive(container, el, v, eid, fit);
    }, 500);
  }

  // Once live, nothing else notices the stream dying: a dropped WebRTC/HLS
  // session leaves the <video> at readyState 4 with no events, so the tile sits
  // on its last frame under a LIVE badge forever. Watch the playback clock and
  // rebuild the player when it stops advancing.
  static LIVE_STALL_MS = 15000;

  _watchLive(container, el, video, eid, fit) {
    if (container._jwpLiveWd) clearInterval(container._jwpLiveWd);
    let lastTime = video.currentTime;
    let lastMove = Date.now();
    let lastTick = lastMove;
    const wd = setInterval(() => {
      if (container._jwpCamEntity !== eid || container._jwpCamEl !== el) {
        clearInterval(wd);
        if (container._jwpLiveWd === wd) container._jwpLiveWd = null;
        return;
      }
      const now = Date.now();
      // A hidden or suspended page stops playback (and these ticks); that is
      // not a dead stream, so restart the clock rather than count it.
      const suspended = now - lastTick > 10000;
      lastTick = now;
      if (document.hidden || suspended) {
        lastMove = now;
        return;
      }
      const same = this._findCamVideo(el) === video;
      if (same && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        lastMove = now;
        return;
      }
      if (same && now - lastMove < JarvisWallPanel.LIVE_STALL_MS) return;
      if (this._hass) {
        this._hass.callService("system_log", "write", {
          message: "JWPDIAG respawn " + eid + " stalled=" + Math.round((now - lastMove) / 1000) + "s t=" + lastTime.toFixed(1),
          level: "warning",
          logger: "jwp.diag",
        });
      }
      this._respawnLivePlayer(container, eid, fit);
    }, 3000);
    container._jwpLiveWd = wd;
  }

  _respawnLivePlayer(container, eid, fit) {
    if (container._jwpLiveWd) {
      clearInterval(container._jwpLiveWd);
      container._jwpLiveWd = null;
    }
    // Leaves the canvas in place, so the last frame stays up meanwhile.
    this._detachFreezeFrame(container);
    const old = container._jwpCamEl;
    if (old) {
      clearInterval(old._jwpWatch);
      old.remove();
      container._jwpCamEl = null;
    }
    this._setCamBadge(container, "● RECONNECT");
    this._spawnLivePlayer(container, eid, fit);
  }

  // This camera's substream stalls for 1-2s at a time (irregular keyframes), and
  // a stalled <video> paints black. Mirror each decoded frame into a canvas
  // behind the video and hide the video whenever it starves, so a stall freezes
  // on the last real frame instead of flashing black. Costs the camera nothing.
  _attachFreezeFrame(container, video, fit) {
    if (container._jwpVideo === video) return;
    this._detachFreezeFrame(container);
    let canvas = container._jwpCanvas;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.style.cssText =
        `position:absolute; inset:0; width:100%; height:100%; object-fit:${fit}; z-index:0;`;
      container.insertBefore(canvas, container.firstChild);
      container._jwpCanvas = canvas;
    }
    const ctx = canvas.getContext("2d");

    const grab = () => {
      if (video.readyState < 2 || !video.videoWidth) return;
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      } catch (e) {
        /* frame not readable yet */
      }
    };

    const show = () => { if (video.style.opacity !== "1") video.style.opacity = "1"; };
    const hide = () => { grab(); video.style.opacity = "0"; };

    video._jwpShow = show;
    video._jwpHide = hide;
    ["playing", "canplay", "timeupdate"].forEach((e) => video.addEventListener(e, show));
    ["waiting", "stalled", "emptied", "error"].forEach((e) => video.addEventListener(e, hide));

    grab();
    container._jwpGrab = setInterval(grab, 1000);
    container._jwpVideo = video;
  }

  // Stops mirroring the current <video> but leaves the canvas (last frame) up.
  _detachFreezeFrame(container) {
    if (container._jwpGrab) {
      clearInterval(container._jwpGrab);
      container._jwpGrab = null;
    }
    if (container._jwpVideo) {
      const v = container._jwpVideo;
      ["playing", "canplay", "timeupdate"].forEach((e) => v.removeEventListener(e, v._jwpShow));
      ["waiting", "stalled", "emptied", "error"].forEach((e) => v.removeEventListener(e, v._jwpHide));
      container._jwpVideo = null;
    }
  }

  _unmountCamView(container) {
    if (!container) return;
    if (this._diag && container._jwpCamEntity) this._diag.unmounts++;
    if (container._jwpOffTimer) {
      clearTimeout(container._jwpOffTimer);
      container._jwpOffTimer = null;
    }
    this._stopPolling(container);
    if (container._jwpLiveWd) {
      clearInterval(container._jwpLiveWd);
      container._jwpLiveWd = null;
    }
    this._detachFreezeFrame(container);
    if (container._jwpCanvas) {
      container._jwpCanvas.remove();
      container._jwpCanvas = null;
    }
    if (container._jwpCamEl) {
      clearInterval(container._jwpCamEl._jwpWatch);
      container._jwpCamEl.remove();
      container._jwpCamEl = null;
    }
    if (container._jwpLiveRetryTimer) {
      clearTimeout(container._jwpLiveRetryTimer);
      container._jwpLiveRetryTimer = null;
    }
    container._jwpCamEntity = null;
  }

  _updateCamHass() {
    [this._els && this._els.cam, this._els && this._els.camModalImg].forEach((c) => {
      if (c && c._jwpCamEl) c._jwpCamEl.hass = this._hass;
    });
  }

  // Still-image fallback for cameras without stream support. Each frame is
  // decoded off-DOM and then swapped in as a whole element, so the visible
  // image is never cleared - a slow or failed snapshot just leaves the last
  // good frame on screen instead of flashing black.
  _startPolling(container, eid) {
    this._stopPolling(container);
    const state = { eid, busy: false, el: null, timer: null };
    container._jwpPoll = state;

    const swapIn = (img) => {
      if (container._jwpPoll !== state) return;
      img.style.cssText = "position:absolute; inset:0; width:100%; height:100%; z-index:0;";
      if (state.el) state.el.replaceWith(img);
      else container.insertBefore(img, container.firstChild);
      state.el = img;
    };

    const tick = () => {
      if (state.busy || document.hidden) return;
      const st = this._hass && this._hass.states[eid];
      const base = st && st.attributes.entity_picture;
      if (!base) return;
      state.busy = true;
      const next = new Image();
      next.onload = () => {
        state.busy = false;
        if (next.decode) next.decode().then(() => swapIn(next)).catch(() => swapIn(next));
        else swapIn(next);
      };
      next.onerror = () => { state.busy = false; };
      next.src = base + (base.includes("?") ? "&" : "?") + "_=" + Date.now();
    };

    tick();
    state.timer = setInterval(tick, 1000);
  }

  _stopPolling(container) {
    const state = container && container._jwpPoll;
    if (!state) return;
    clearInterval(state.timer);
    if (state.el) state.el.remove();
    container._jwpPoll = null;
  }

  _tick() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    this._els.clock.textContent = clock;
    this._els.clockmini.textContent = clock;
    this._els.date.textContent = `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
    const h = d.getHours();
    const period = h < 5 ? "NIGHT" : h < 12 ? "MORNING" : h < 17 ? "AFTERNOON" : h < 21 ? "EVENING" : "NIGHT";
    this._els.greeting.textContent = `GOOD ${period}, SIR.`;
    this._tickMedia();
  }

  _fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = String(sec % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
  }

  // HA only reports media_position when it changes, so extrapolate from
  // media_position_updated_at while playing.
  _tickMedia() {
    const p = this._mediaProg;
    const body = this._els && this._els.mediaBody;
    if (!p || !body) return;
    let pos = p.pos + (p.playing ? (Date.now() - p.at) / 1000 : 0);
    if (p.dur) pos = Math.min(pos, p.dur);
    const elapsed = body.querySelector(".jwp-media-elapsed");
    const fill = body.querySelector(".jwp-media-progress");
    if (elapsed) elapsed.textContent = this._fmtTime(pos);
    if (fill) fill.style.right = `${p.dur ? 100 - (pos / p.dur) * 100 : 100}%`;
  }

  _startTyping() {
    const phrase = "> systems nominal // awaiting command.";
    let i = 0;
    this._typeTimer = setInterval(() => {
      i = (i + 1) % (phrase.length + 24);
      this._els.typed.textContent = phrase.slice(0, Math.min(i, phrase.length));
    }, 65);
  }

  _wxIcon(condition, size) {
    size = size || 22;
    const cloud = `<path d="M6 15a3.5 3.5 0 0 1 .3-6.98A5 5 0 0 1 16 9.2 3.5 3.5 0 0 1 15.5 16H6.5"/>`;
    const sun = `<circle cx="11" cy="11" r="3.2"/><g stroke-linecap="round"><line x1="11" y1="2" x2="11" y2="4.4"/><line x1="11" y1="17.6" x2="11" y2="20"/><line x1="2" y1="11" x2="4.4" y2="11"/><line x1="17.6" y1="11" x2="20" y2="11"/><line x1="4.8" y1="4.8" x2="6.5" y2="6.5"/><line x1="15.5" y1="15.5" x2="17.2" y2="17.2"/><line x1="4.8" y1="17.2" x2="6.5" y2="15.5"/><line x1="15.5" y1="6.5" x2="17.2" y2="4.8"/></g>`;
    const moon = `<path d="M15 4a7 7 0 1 0 5 11 6 6 0 0 1-5-11Z"/>`;
    const partly = `<circle cx="7" cy="7.5" r="2.4"/><g stroke-linecap="round"><line x1="7" y1="1.5" x2="7" y2="3.2"/><line x1="1.5" y1="7.5" x2="3.2" y2="7.5"/><line x1="2.8" y1="3" x2="4" y2="4.2"/></g><path d="M7 15.5a3.3 3.3 0 0 1 .3-6.6 4.7 4.7 0 0 1 9.2.6 3.3 3.3 0 0 1-.5 6H7.4"/>`;
    const rain = `<g stroke-linecap="round"><line x1="8" y1="18" x2="7" y2="21"/><line x1="12" y1="18" x2="11" y2="21"/><line x1="16" y1="18" x2="15" y2="21"/></g>`;
    const snow = `<g stroke-linecap="round"><line x1="8" y1="18" x2="8" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="16" y1="18" x2="16" y2="21"/></g>`;
    const bolt = `<path d="M12.5 15l-2.5 4h2.1L11 23l4-5h-2.1L14.5 15Z" fill="currentColor" stroke="none"/>`;
    const wind = `<g stroke-linecap="round"><line x1="2" y1="9" x2="15" y2="9"/><line x1="2" y1="13" x2="18" y2="13"/><line x1="2" y1="17" x2="12" y2="17"/></g>`;
    const fogLines = `<g stroke-linecap="round"><line x1="3" y1="17" x2="19" y2="17"/><line x1="3" y1="20" x2="19" y2="20"/></g>`;
    const map = {
      sunny: sun,
      "clear-night": moon,
      partlycloudy: partly,
      cloudy: cloud,
      fog: cloud + fogLines,
      windy: wind,
      "windy-variant": wind,
      rainy: cloud + rain,
      pouring: cloud + rain,
      "lightning-rainy": cloud + bolt,
      lightning: bolt,
      snowy: cloud + snow,
      "snowy-rainy": cloud + snow,
      hail: cloud + snow,
      exceptional: `<path d="M12 3l9 16H3Z"/><line x1="12" y1="9" x2="12" y2="14" stroke-linecap="round"/><circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none"/>`,
    };
    const body = map[condition] || cloud;
    return `<svg width="${size}" height="${size}" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round">${body}</svg>`;
  }

  async _fetchForecast(eid) {
    if (!this._hass || !eid) return;
    const now = Date.now();
    if (this._forecastEntity === eid && this._forecastFetchedAt && now - this._forecastFetchedAt < 15 * 60 * 1000) return;
    this._forecastEntity = eid;
    this._forecastFetchedAt = now;
    try {
      const resp = await this._hass.callWS({
        type: "call_service",
        domain: "weather",
        service: "get_forecasts",
        service_data: { type: "daily" },
        target: { entity_id: eid },
        return_response: true,
      });
      this._forecastCache = (resp && resp.response && resp.response[eid] && resp.response[eid].forecast) || null;
    } catch (e) {
      this._forecastCache = null;
    }
    this._renderWeatherOnly();
  }

  _friendlyName(entityId, stateObj) {
    const name = (stateObj && stateObj.attributes && stateObj.attributes.friendly_name) || entityId;
    return name.replace(/\s*switch\s*\d*\s*$/i, "").trim();
  }

  _render() {
    const hass = this._hass;
    const cfg = this._config;
    if (!hass) return;

    const allEntities = Object.keys(hass.states).length;
    this._els.devices.textContent = `DEVICES ${allEntities} TRACKED`;

    const hwState = hass.states["sensor.hac_homework"];
    const hwStudents = hwState?.attributes?.students || {};
    const hasHomework = Object.values(hwStudents).some((s) => s.has_homework);
    const hwSignature = this._homeworkSignature(hwStudents);
    const hwSeen = hwSignature && hwSignature === localStorage.getItem("jwp-homework-seen");
    this._els.homeworkIcon.classList.toggle("jwp-active", hasHomework && !hwSeen);

    if (this._sectionChanged("lights", cfg.lights)) {
    const lightStates = cfg.lights
      .map((eid) => hass.states[eid])
      .filter(Boolean);
    const onCount = lightStates.filter((s) => s.state === "on").length;
    this._els.lightsCount.textContent = `${onCount}/${lightStates.length} ACTIVE`;
    this._els.lightsGrid.innerHTML = lightStates.map((s) => {
      const on = s.state === "on";
      const pct = on ? Math.round(((s.attributes.brightness || 255) / 255) * 100) : 0;
      const c = 2 * Math.PI * 18;
      const dash = `${(pct / 100 * c).toFixed(1)} ${c.toFixed(1)}`;
      const color = on ? "#2ff0ff" : "#3f5b64";
      const glow = on ? "rgba(47,240,255,.8)" : "transparent";
      return `<div class="jwp-light" data-entity="${s.entity_id}" style="border-color:${on ? "rgba(90,220,255,.35)" : "rgba(90,220,255,.12)"}; background:${on ? "rgba(47,240,255,.06)" : "rgba(20,60,74,.12)"};">
        <div style="display:flex; justify-content:space-between; width:100%; align-items:flex-start;">
          <span style="font-family:'Share Tech Mono',monospace; font-size:20px; color:${color}; text-shadow:0 0 10px ${glow};">${on ? "◈" : "○"}</span>
          <svg viewBox="0 0 44 44" width="40" height="40"><circle cx="22" cy="22" r="18" fill="none" stroke="rgba(90,220,255,.14)" stroke-width="3"/><circle cx="22" cy="22" r="18" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(-90 22 22)"/><text x="22" y="27" text-anchor="middle" font-family="Share Tech Mono,monospace" font-size="12" fill="#eafcff">${on ? pct : "—"}</text></svg>
        </div>
        <div style="font-size:14px; color:#eafcff; letter-spacing:.5px;">${this._friendlyName(s.entity_id, s)}</div>
        <div style="font-size:11px; color:#4fb8cf; letter-spacing:2px; text-transform:uppercase;">${on ? pct + "% BRIGHT" : "OFF"}</div>
      </div>`;
    }).join("");
    this._els.lightsGrid.querySelectorAll(".jwp-light").forEach((el) => {
      let pressTimer = null;
      let longPressed = false;
      const eid = el.getAttribute("data-entity");
      const doTap = () => hass.callService(eid.split(".")[0], "toggle", { entity_id: eid });
      const doLongPress = () => {
        const ev = new CustomEvent("hass-more-info", {
          detail: { entityId: eid },
          bubbles: true,
          composed: true,
        });
        el.dispatchEvent(ev);
      };
      const startPress = () => {
        longPressed = false;
        pressTimer = setTimeout(() => {
          longPressed = true;
          doLongPress();
        }, 500);
      };
      const cancelPress = () => clearTimeout(pressTimer);
      el.addEventListener("mousedown", startPress);
      el.addEventListener("mouseup", cancelPress);
      el.addEventListener("mouseleave", cancelPress);
      el.addEventListener("click", () => {
        if (!longPressed) doTap();
      });
      el.addEventListener("touchstart", (ev) => { ev.preventDefault(); startPress(); }, { passive: false });
      el.addEventListener("touchend", (ev) => {
        ev.preventDefault();
        cancelPress();
        if (!longPressed) doTap();
      });
      el.addEventListener("touchcancel", cancelPress);
      el.addEventListener("touchmove", cancelPress);
      el.addEventListener("contextmenu", (ev) => ev.preventDefault());
    });
    }

    if (this._sectionChanged("climate", cfg.climate)) {
    const modeIcon ={ off: "⏻", heat: "🔥", cool: "❄", heat_cool: "☯", auto: "☯", dry: "💧", fan_only: "🌀" };
    this._els.climateList.innerHTML = cfg.climate.map((eid) => {
      const s = hass.states[eid];
      if (!s) return "";
      const cur = s.attributes.current_temperature ?? "—";
      const target = s.attributes.temperature;
      const modes = s.attributes.hvac_modes || [s.state];
      const step = s.attributes.target_temp_step || 0.5;
      return `<div style="border:1px solid rgba(90,220,255,.16); background:linear-gradient(160deg,rgba(20,60,74,.3),rgba(6,26,34,.1)); padding:12px 14px;">
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="font-family:'Orbitron',sans-serif; font-size:30px; color:#5daeea; line-height:1;">${cur}<span style="font-size:14px;">°</span></div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:14px; color:#eafcff; letter-spacing:.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this._friendlyName(eid, s)}</div>
            <div style="font-size:11px; color:#4fb8cf; letter-spacing:2px; text-transform:uppercase;">${s.state}${target ? " · target " + target + "°" : ""}</div>
          </div>
          ${target != null ? `
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <span class="jwp-btn" data-climate="${eid}" data-temp-action="down" style="padding:6px 10px;">−</span>
            <span class="jwp-btn" data-climate="${eid}" data-temp-action="up" style="padding:6px 10px;">+</span>
          </div>` : ""}
        </div>
        <div style="display:flex; gap:6px; margin-top:10px;">
          ${modes.map((m) => `<span class="jwp-btn ${m === s.state ? "jwp-active" : ""}" data-climate="${eid}" data-hvac-mode="${m}" style="padding:6px 8px; font-size:14px;">${modeIcon[m] || m[0].toUpperCase()}</span>`).join("")}
        </div>
      </div>`;
    }).join("");
    this._els.climateList.querySelectorAll("[data-hvac-mode]").forEach((el) => {
      el.addEventListener("click", () => {
        hass.callService("climate", "set_hvac_mode", {
          entity_id: el.getAttribute("data-climate"),
          hvac_mode: el.getAttribute("data-hvac-mode"),
        });
      });
    });
    this._els.climateList.querySelectorAll("[data-temp-action]").forEach((el) => {
      el.addEventListener("click", () => {
        const eid = el.getAttribute("data-climate");
        const s = hass.states[eid];
        const step = s.attributes.target_temp_step || 0.5;
        const dir = el.getAttribute("data-temp-action") === "up" ? 1 : -1;
        const next = (s.attributes.temperature || 0) + dir * step;
        hass.callService("climate", "set_temperature", { entity_id: eid, temperature: next });
      });
    });
    }

    if (this._sectionChanged("media", [...cfg.media_players, cfg.volume_entity])) {
    // A playing player wins; otherwise keep showing a paused one so it can be resumed.
    const activeMediaPlayer =
      cfg.media_players.find((eid) => hass.states[eid]?.state === "playing") ||
      cfg.media_players.find((eid) => ["paused", "buffering"].includes(hass.states[eid]?.state));
    const mp = activeMediaPlayer && hass.states[activeMediaPlayer];
    this._mediaProg = null;

    if (mp) {
      const playing = mp.state === "playing";
      const title = mp.attributes.media_title || "—";
      const artist = mp.attributes.media_artist || mp.attributes.app_name || "";
      const album = mp.attributes.media_album_name || "";
      const dev = cfg.volume_entity && hass.states[cfg.volume_entity];
      const onDevice = dev && (!mp.attributes.source || mp.attributes.source === dev.attributes.friendly_name);
      const volEntity = onDevice ? cfg.volume_entity : activeMediaPlayer;
      const volState = onDevice ? dev : mp;
      const volFeat = volState.attributes.supported_features || 0;
      const vol = volState.attributes.volume_level != null ? Math.round(volState.attributes.volume_level * 100) : 0;
      const muted = !!volState.attributes.is_volume_muted;
      const shuffle = !!mp.attributes.shuffle;
      const repeat = mp.attributes.repeat || "off";
      const dur = Number(mp.attributes.media_duration) || 0;
      const hasPos = mp.attributes.media_position != null;
      if (hasPos || dur) {
        const upd = Date.parse(mp.attributes.media_position_updated_at || "");
        this._mediaProg = {
          pos: Number(mp.attributes.media_position) || 0,
          at: isNaN(upd) ? Date.now() : upd,
          dur,
          playing,
        };
      }
      const art = mp.attributes.entity_picture;
      const feat = mp.attributes.supported_features || 0;
      const ic = (name) => `<svg viewBox="0 0 24 24"><path d="${JWP_MEDIA_ICONS[name]}"/></svg>`;
      this._els.mediaBody.innerHTML = `
        ${art ? `<div class="jwp-media-art" style="background-image:url('${art}');"></div>` : ""}
        <div class="jwp-media-inner">
          <div class="jwp-media-head">
            <div class="jwp-media-cover" ${art ? `style="background-image:url('${art}');"` : ""}>${art ? "" : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${JWP_MEDIA_ICONS.note}"/></svg>`}</div>
            <div class="jwp-media-meta">
              <div class="jwp-media-source ${playing ? "" : "jwp-paused"}">
                <span class="jwp-media-eq"><i></i><i></i><i></i><i></i></span>
                ${playing ? "" : `<b>${mp.state}</b>`}
                <span style="overflow:hidden; text-overflow:ellipsis;">${this._friendlyName(activeMediaPlayer, mp)}</span>
              </div>
              <div class="jwp-media-title">${title}</div>
              <div class="jwp-media-sub">${[artist, album].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          ${this._mediaProg ? `
          <div class="jwp-media-row">
            <span class="jwp-media-time jwp-media-elapsed">0:00</span>
            <span class="jwp-media-bar jwp-media-seek" ${feat & 2 && dur ? `data-seek="1" style="cursor:pointer;"` : ""}><span class="jwp-media-fill jwp-media-progress"></span></span>
            <span class="jwp-media-time jwp-media-total">${dur ? this._fmtTime(dur) : "--:--"}</span>
          </div>` : ""}
          <div class="jwp-media-transport">
            ${feat & 32768 ? `<span class="jwp-media-btn ${shuffle ? "jwp-on" : "jwp-dim"}" data-mp-toggle="shuffle">${ic("shuffle")}</span>` : ""}
            ${feat & 16 ? `<span class="jwp-media-btn" data-mp-action="media_previous_track">${ic("prev")}</span>` : ""}
            ${feat & (1 | 16384) ? `<span class="jwp-media-btn jwp-main" data-mp-action="media_play_pause">${ic(playing ? "pause" : "play")}</span>` : ""}
            ${feat & 32 ? `<span class="jwp-media-btn" data-mp-action="media_next_track">${ic("next")}</span>` : ""}
            ${feat & 262144 ? `<span class="jwp-media-btn ${repeat === "off" ? "jwp-dim" : "jwp-on"}" data-mp-toggle="repeat">${ic(repeat === "one" ? "repeatOne" : "repeat")}</span>` : ""}
          </div>
          <div class="jwp-media-vol">
            <span class="jwp-media-btn ${muted ? "jwp-dim" : ""}" ${volFeat & 8 ? `data-mute="1"` : ""}>${ic(muted ? "mute" : "volume")}</span>
            <span class="jwp-media-bar" ${volFeat & 4 ? `data-volume="1" style="cursor:pointer;"` : ""}><span class="jwp-media-fill" style="right:${100 - vol}%; opacity:${muted ? 0.3 : 1};"></span></span>
            <span class="jwp-media-time">${vol}%</span>
          </div>
        </div>`;
      this._tickMedia();
      const frac = (el, ev) => {
        const r = el.getBoundingClientRect();
        return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      };
      const call = (service, data) => hass.callService("media_player", service, { entity_id: activeMediaPlayer, ...data });
      this._els.mediaBody.querySelector("[data-seek]")?.addEventListener("click", (ev) => {
        call("media_seek", { seek_position: frac(ev.currentTarget, ev) * dur });
      });
      this._els.mediaBody.querySelector("[data-volume]")?.addEventListener("click", (ev) => {
        call("volume_set", { entity_id: volEntity, volume_level: Math.round(frac(ev.currentTarget, ev) * 100) / 100 });
      });
      this._els.mediaBody.querySelector("[data-mute]")?.addEventListener("click", () => {
        call("volume_mute", { entity_id: volEntity, is_volume_muted: !muted });
      });
      this._els.mediaBody.querySelector("[data-mp-toggle='shuffle']")?.addEventListener("click", () => {
        call("shuffle_set", { shuffle: !shuffle });
      });
      this._els.mediaBody.querySelector("[data-mp-toggle='repeat']")?.addEventListener("click", () => {
        call("repeat_set", { repeat: { off: "all", all: "one", one: "off" }[repeat] || "off" });
      });
      this._els.mediaBody.querySelectorAll("[data-mp-action]").forEach((el) => {
        el.addEventListener("click", () => {
          hass.callService("media_player", el.getAttribute("data-mp-action"), { entity_id: activeMediaPlayer });
        });
      });
    } else {
      this._els.mediaBody.innerHTML = `<div class="jwp-media-empty"><svg viewBox="0 0 24 24"><path d="${JWP_MEDIA_ICONS.note}"/></svg>NO ACTIVE MEDIA</div>`;
    }
    const nowPlaying = !!mp && mp.state === "playing";
    if (nowPlaying !== this._lastPlayingState) {
      this._lastPlayingState = nowPlaying;
      this._mediaTab = null;
    }
    this._mediaPlaying = nowPlaying;
    this._renderTabs();
    }

    if (this._sectionChanged("weather", [cfg.weather])) {
      if (cfg.weather) this._fetchForecast(cfg.weather);
      this._renderWeatherOnly();
    }

    if (this._sectionChanged("alarm", [cfg.alarm])) {
    const alarm = cfg.alarm && hass.states[cfg.alarm];
    if (alarm) {
      const armed = alarm.state && alarm.state.startsWith("armed");
      const triggered = alarm.state === "triggered";
      this._els.securityPanel.classList.toggle("jwp-triggered", triggered);
      if (triggered) {
        this._els.alarmState.textContent = "⚠ TRIGGERED";
        this._els.alarmState.classList.add("jwp-triggered-text");
      } else {
        this._els.alarmState.textContent = `Security · ${alarm.state.replace(/_/g, " ").toUpperCase()}`;
        this._els.alarmState.classList.remove("jwp-triggered-text");
      }
      const armModes = (cfg.alarm_modes && cfg.alarm_modes.length
        ? cfg.alarm_modes
        : ["armed_home", "armed_away", "armed_night"]
      ).map((m) => ({ mode: m.replace("armed_", ""), label: m.replace("armed_", "").toUpperCase() }));

      const openSensors = alarm.attributes && alarm.attributes.open_sensors;
      const blockedList = openSensors && Object.keys(openSensors).length
        ? Object.entries(openSensors).map(([eid, name]) => name || this._friendlyName(eid, hass.states[eid])).join(", ")
        : null;
      this._els.alarmBlocked.textContent = blockedList ? `⚠ Open: ${blockedList}` : "";
      this._els.alarmBlocked.style.display = blockedList ? "block" : "none";

      if (alarm.state === "disarmed") {
        this._els.alarmButtons.innerHTML = armModes
          .map((m) => `<span class="jwp-btn" data-arm-mode="${m.mode}">${m.label}</span>`)
          .join("");
        this._els.alarmButtons.querySelectorAll("[data-arm-mode]").forEach((el) => {
          el.addEventListener("click", () => {
            const mode = el.getAttribute("data-arm-mode");
            hass.callService("alarmo", "arm", { entity_id: cfg.alarm, mode, code: this._code || undefined });
            this._code = "";
            this._els.codeDisplay.textContent = "";
          });
        });
      } else {
        const currentMode = armModes.find((m) => alarm.state === "armed_" + m.mode);
        this._els.alarmButtons.innerHTML = `
          <span class="jwp-btn jwp-active" style="flex:1; cursor:default;">${currentMode ? currentMode.label : alarm.state.replace(/_/g, " ").toUpperCase()}</span>
          <span class="jwp-btn" data-action="disarm" style="flex:1;">DISARM</span>`;
        this._els.alarmButtons.querySelector('[data-action="disarm"]').addEventListener("click", () => {
          hass.callService("alarm_control_panel", "alarm_disarm", {
            entity_id: cfg.alarm,
            code: this._code || undefined,
          });
          this._code = "";
          this._els.codeDisplay.textContent = "";
        });
      }
    }
    }

    if (this._sectionChanged("lock", [cfg.lock])) {
    const lock = cfg.lock && hass.states[cfg.lock];
    if (lock) {
      const locked = lock.state === "locked";
      const jammed = lock.state === "jammed";
      const color = jammed ? "#ffcc55" : locked ? "#9dffc4" : "#ff9a7a";
      const statusText = jammed ? "Jammed" : locked ? "Locked · Secure" : "Unlocked";
      const btnLabel = jammed ? "RETRY" : locked ? "UNLOCK" : "LOCK";
      this._els.lockPanel.innerHTML = `
        <div class="jwp-lock-row">
          <div style="display:flex; align-items:center; gap:12px;">
            <span style="font-family:'Share Tech Mono',monospace; color:${color}; font-size:22px;">${jammed ? "⚠" : locked ? "▣" : "▢"}</span>
            <div>
              <div style="font-size:15px; color:#eafcff; letter-spacing:1px;">${this._friendlyName(cfg.lock, lock)}</div>
              <div style="font-size:12px; color:${jammed ? "#ffcc55" : "#4fb8cf"}; letter-spacing:2px; text-transform:uppercase;">${statusText}</div>
            </div>
          </div>
          <span class="jwp-btn ${locked ? "jwp-active" : ""}" data-action="toggle-lock" style="flex:none; padding:6px 12px;">${btnLabel}</span>
        </div>`;
      this._els.lockPanel.querySelector('[data-action="toggle-lock"]').addEventListener("click", () => {
        hass.callService("lock", jammed || !locked ? "lock" : "unlock", { entity_id: cfg.lock });
      });
    } else {
      this._els.lockPanel.innerHTML = "";
    }
    }

    if (this._sectionChanged("camera", [this._activeCamera])) {
      this._renderCamPreview();
    }
    if (this._els.camModal.classList.contains("jwp-open") && this._sectionChanged("cameraModal", [this._activeCamera])) {
      this._renderCamModal();
    }

    if (this._sectionChanged("perimeter", [cfg.garage, cfg.entrance_light])) {
    const tiles = [];
    if (cfg.garage && hass.states[cfg.garage]) {
      const g = hass.states[cfg.garage];
      const closed = g.state === "closed";
      tiles.push(`<div class="jwp-panel" style="flex:1; text-align:center; padding:10px; cursor:pointer;" data-entity="${cfg.garage}" data-domain="cover">
        <div style="font-family:'Share Tech Mono',monospace; font-size:18px; color:${closed ? "#9dffc4" : "#ffb27a"};">▤</div>
        <div style="font-size:12px; color:#eafcff; margin-top:4px;">${this._friendlyName(cfg.garage, g)}</div>
        <div style="font-size:10px; color:#4fb8cf; letter-spacing:1px;">${g.state.toUpperCase()}</div>
      </div>`);
    }
    if (cfg.entrance_light && hass.states[cfg.entrance_light]) {
      const l = hass.states[cfg.entrance_light];
      const on = l.state === "on";
      tiles.push(`<div class="jwp-panel" style="flex:1; text-align:center; padding:10px; cursor:pointer;" data-entity="${cfg.entrance_light}" data-domain="light">
        <div style="font-family:'Share Tech Mono',monospace; font-size:18px; color:${on ? "#ffe08a" : "#4a6b76"};">☀</div>
        <div style="font-size:12px; color:#eafcff; margin-top:4px;">${this._friendlyName(cfg.entrance_light, l)}</div>
        <div style="font-size:10px; color:${on ? "#9dffc4" : "#4fb8cf"}; letter-spacing:1px;">${l.state.toUpperCase()}</div>
      </div>`);
    }
    this._els.perimeterTiles.innerHTML = tiles.join("");
    this._els.perimeterTiles.querySelectorAll("[data-entity]").forEach((el) => {
      el.style.webkitUserSelect = "none";
      el.style.userSelect = "none";
      el.style.webkitTouchCallout = "none";
      const eid = el.getAttribute("data-entity");
      const domain = el.getAttribute("data-domain");
      const doTap = () => {
        if (domain === "cover") {
          const st = hass.states[eid].state;
          if (st === "opening" || st === "closing") {
            hass.callService("cover", "stop_cover", { entity_id: eid });
          } else {
            hass.callService("cover", st === "closed" ? "open_cover" : "close_cover", { entity_id: eid });
          }
        } else {
          hass.callService(domain, "toggle", { entity_id: eid });
        }
      };
      const doLongPress = () => {
        el.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: eid }, bubbles: true, composed: true }));
      };
      let pressTimer = null;
      let longPressed = false;
      const startPress = () => {
        longPressed = false;
        pressTimer = setTimeout(() => { longPressed = true; doLongPress(); }, 500);
      };
      const cancelPress = () => clearTimeout(pressTimer);
      el.addEventListener("mousedown", startPress);
      el.addEventListener("mouseup", cancelPress);
      el.addEventListener("mouseleave", cancelPress);
      el.addEventListener("click", () => { if (!longPressed) doTap(); });
      el.addEventListener("touchstart", (ev) => { ev.preventDefault(); startPress(); }, { passive: false });
      el.addEventListener("touchend", (ev) => { ev.preventDefault(); cancelPress(); if (!longPressed) doTap(); });
      el.addEventListener("touchcancel", cancelPress);
      el.addEventListener("touchmove", cancelPress);
      el.addEventListener("contextmenu", (ev) => ev.preventDefault());
    });
    }

    const sceneIds = cfg.scenes.map((sc) => (typeof sc === "string" ? sc : sc.entity));
    if (this._sectionChanged("scenes", sceneIds)) {
    this._els.scenesList.innerHTML = cfg.scenes.map((sc) => {
      const eid = typeof sc === "string" ? sc : sc.entity;
      const s = hass.states[eid];
      const domain = eid.split(".")[0];
      const active = s && s.state === "on";
      const confetti = eid === "input_boolean.party" && active ? " 🎉" : "";
      return `<div class="jwp-scene" data-entity="${eid}" data-domain="${domain}" style="${active ? "border-color:rgba(157,255,196,.4); background:rgba(157,255,196,.07);" : ""}">
        <span style="font-family:'Share Tech Mono',monospace; font-size:18px; color:${active ? "#9dffc4" : "#57c3da"};">▶</span>
        <div style="flex:1;">
          <div style="font-size:15px; color:#eafcff; letter-spacing:1px;">${(sc.name) || this._friendlyName(eid, s)}${confetti}</div>
        </div>
      </div>`;
    }).join("");
    this._els.scenesList.querySelectorAll(".jwp-scene").forEach((el) => {
      el.addEventListener("click", () => {
        const eid = el.getAttribute("data-entity");
        const domain = el.getAttribute("data-domain");
        const service = domain === "input_boolean" ? "toggle" : "turn_on";
        hass.callService(domain, service, { entity_id: eid });
      });
    });
    }

    if (this._sectionChanged("calendar", [cfg.calendar])) {
    if (cfg.calendar && hass.states[cfg.calendar]) {
      const cal = hass.states[cfg.calendar];
      const summary = cal.attributes.message || "No upcoming event";
      const when = cal.attributes.start_time || "";
      this._els.eventPanel.innerHTML = `
        <div class="jwp-label">Next Event</div>
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:3px; height:38px; background:linear-gradient(#2ff0ff,#9dffc4);"></div>
          <div>
            <div style="font-size:17px; color:#eafcff; font-weight:600;">${summary}</div>
            <div style="font-size:13px; color:#4fb8cf; letter-spacing:1px;">${when}</div>
          </div>
        </div>`;
    } else {
      this._els.eventPanel.innerHTML = "";
    }
    }
  }

  _renderWeatherOnly() {
    const hass = this._hass;
    const cfg = this._config;
    const wx = cfg.weather && hass.states[cfg.weather];
    if (!wx) {
      this._els.weatherBody.innerHTML = `<div style="color:#4fb8cf; font-size:13px;">No weather entity configured</div>`;
      return;
    }
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const forecast = (this._forecastCache || wx.attributes.forecast || []).slice(0, 7);
    this._els.weatherBody.innerHTML = `
      <div style="display:flex; align-items:center; gap:14px;">
        <div style="color:#8fe3f4;">${this._wxIcon(wx.state, 38)}</div>
        <div>
          <div style="font-family:'Orbitron',sans-serif; font-size:28px; color:#eafcff; line-height:1;">${Math.round(wx.attributes.temperature)}°</div>
          <div style="font-size:11px; color:#4fb8cf; letter-spacing:2px; text-transform:uppercase; margin-top:4px;">${wx.state.replace(/-/g, " ")}</div>
        </div>
        ${wx.attributes.humidity != null ? `<div style="margin-left:auto; text-align:right; font-size:11px; color:#57c3da;">HUMIDITY<br><span style="color:#eafcff; font-size:14px;">${wx.attributes.humidity}%</span></div>` : ""}
      </div>
      ${forecast.length ? `<div class="jwp-weather-forecast">
        ${forecast.map((f) => `<div class="jwp-weather-day">
          <div style="font-size:10px; color:#4fb8cf; letter-spacing:1px;">${days[new Date(f.datetime).getDay()]}</div>
          <div style="color:#8fe3f4;">${this._wxIcon(f.condition, 20)}</div>
          <div style="font-size:12px; color:#eafcff;">${f.temperature != null ? Math.round(f.temperature) + "°" : "—"}</div>
          <div style="font-size:11px; color:#5fd0e6;">${f.templow != null ? Math.round(f.templow) + "°" : ""}</div>
          ${f.precipitation_probability != null ? `<div style="font-size:10px; color:#57c3da; margin-top:3px;">${f.precipitation_probability}%</div>` : ""}
        </div>`).join("")}
      </div>` : ""}`;
  }

  _renderTabs() {
    const active = this._mediaTab || (this._mediaPlaying ? "media" : "weather");
    this._els.tabs.forEach((el) => {
      el.classList.toggle("jwp-tab-active", el.getAttribute("data-tab") === active);
    });
    this._els.mediaBody.style.display = active === "media" ? "block" : "none";
    this._els.weatherBody.style.display = active === "weather" ? "block" : "none";
  }

  // A Frigate camera reports "unavailable" for ~10s every time its ffmpeg
  // worker restarts. Tearing the player down on each blip is expensive - it
  // destroys the <video> and costs a full remount plus a 20s stream
  // renegotiation, which reads as "the picture keeps vanishing". So keep the
  // last good view up and only fall back to CAMERA OFFLINE once the camera has
  // really been gone this long.
  static CAM_OFFLINE_GRACE_MS = 30000;

  _renderCamPreview() {
    const hass = this._hass;
    const eid = this._activeCamera;
    const s = eid && hass.states[eid];
    const c = this._els.cam;

    const showOffline = () => {
      this._unmountCamView(c);
      c.innerHTML = `<span style="font-family:'Share Tech Mono',monospace; font-size:13px; color:#57c3da;">CAMERA OFFLINE</span>`;
    };

    if (s && s.state !== "unavailable") {
      if (c._jwpOffTimer) {
        clearTimeout(c._jwpOffTimer);
        c._jwpOffTimer = null;
      }
      this._mountCamView(
        c,
        eid,
        "cover",
        `<span class="jwp-cam-badge" style="position:absolute; top:8px; right:10px; z-index:2; font-size:10px; color:#ff7a7a; letter-spacing:2px; animation:jwp-blink 1.4s infinite;">● LIVE</span>`
      );
      return;
    }

    // Nothing mounted yet, so there is no picture worth preserving.
    if (!c._jwpCamEntity) {
      showOffline();
      return;
    }
    if (c._jwpOffTimer) return;
    c._jwpOffTimer = setTimeout(() => {
      c._jwpOffTimer = null;
      const cur = this._hass && this._hass.states[eid];
      if (!cur || cur.state === "unavailable") showOffline();
    }, JarvisWallPanel.CAM_OFFLINE_GRACE_MS);
  }

  // Stable fingerprint of "what's currently outstanding" — used to know
  // whether the user has already acknowledged this exact set (localStorage),
  // vs. a new/changed assignment showing up that should re-light the icon.
  _homeworkSignature(students) {
    const keys = Object.entries(students).flatMap(([kid, data]) =>
      (data.outstanding || []).map((a) => `${kid}|${a.class}|${a.name}|${a.dateDue}`)
    );
    return keys.sort().join(";");
  }

  // Tapping the homework icon opens this — grouped by kid, straight from
  // sensor.hac_homework's attributes (hac-homework Docker service polls HAC
  // itself every few hours; this just displays whatever it last found).
  // Tapping a kid's name toggles a per-class grades breakdown (every scored
  // assignment, not just outstanding ones) below their outstanding list.
  _renderHomeworkModal() {
    const students = this._hass?.states["sensor.hac_homework"]?.attributes?.students || {};
    const labels = this._config.homework_names || {};
    this._homeworkGradesOpen = this._homeworkGradesOpen || {};
    const html = Object.entries(students).map(([key, data]) => {
      const name = labels[key] || key;
      const gradesOpen = !!this._homeworkGradesOpen[key];
      const header = `<div class="jwp-homework-kid${gradesOpen ? " jwp-grades-open" : ""}" data-kid="${key}">${name}</div>`;
      const outstandingHtml = !data.outstanding || !data.outstanding.length
        ? `<div class="jwp-homework-empty">Nothing outstanding.</div>`
        : data.outstanding.map((a) => `
          <div class="jwp-homework-item">
            <span class="jwp-homework-item-name">${a.name}${a.badges?.includes("missing") ? " — MISSING" : ""}</span>
            <span class="jwp-homework-item-meta">${a.class} · due ${a.dateDue}</span>
          </div>`).join("");
      const gradesHtml = gradesOpen ? this._renderGradesForKid(data) : "";
      return `<div>${header}${outstandingHtml}${gradesHtml}</div>`;
    }).join("");
    this._els.homeworkModalBody.innerHTML = html || `<div class="jwp-homework-empty">No data yet.</div>`;
    this._els.homeworkModalBody.querySelectorAll(".jwp-homework-kid").forEach((el) => {
      el.addEventListener("click", () => {
        const kid = el.dataset.kid;
        this._homeworkGradesOpen[kid] = !this._homeworkGradesOpen[kid];
        this._renderHomeworkModal();
      });
    });
  }

  _renderGradesForKid(data) {
    const classes = data.classes || [];
    if (!classes.length) return `<div class="jwp-homework-empty">No grade data yet.</div>`;
    return classes.map((c) => {
      const rows = (c.assignments || []).map((a) => `
        <div class="jwp-grades-row">
          <span>${a.name}${a.badges?.includes("dropped") ? " (dropped)" : ""}</span>
          <span class="jwp-grades-row-score">${a.score || "—"}${a.totalPoints ? ` / ${a.totalPoints}` : ""}</span>
        </div>`).join("");
      return `<div class="jwp-grades-class"><div class="jwp-grades-class-name">${c.class}</div>${rows}</div>`;
    }).join("");
  }

  // Tapping "Next Event" opens this — a full month grid (days with events
  // marked) plus a scrollable list of that month's events, fetched on demand
  // from HA's own calendar REST API (not from hass.states, which only ever
  // carries the single next upcoming event for the small panel).
  async _loadCalendarMonth() {
    const y = this._calendarViewYear, m = this._calendarViewMonth;
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    this._els.calendarModalLabel.textContent = `${monthNames[m]} ${y}`;

    const pad = (n) => String(n).padStart(2, "0");
    const toParam = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00`;
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 1);

    // Guards against a stale response landing after the user has already
    // clicked to a different month — only the most recent request may render.
    const reqId = (this._calendarReqId = (this._calendarReqId || 0) + 1);
    let events = [];
    try {
      events = await this._hass.callApi(
        "GET",
        `calendars/${this._config.calendar}?start=${encodeURIComponent(toParam(start))}&end=${encodeURIComponent(toParam(end))}`
      );
    } catch (e) {
      events = [];
    }
    if (reqId !== this._calendarReqId) return;
    this._renderCalendarMonth(y, m, events || []);
  }

  _renderCalendarMonth(y, m, events) {
    const dows = ["S", "M", "T", "W", "T", "F", "S"];
    const firstDow = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const today = new Date();
    const isToday = (day) => today.getFullYear() === y && today.getMonth() === m && today.getDate() === day;

    const eventsByDay = {};
    for (const ev of events) {
      const startStr = ev.start && (ev.start.dateTime || ev.start.date);
      if (!startStr) continue;
      const d = new Date(startStr);
      if (d.getFullYear() === y && d.getMonth() === m) {
        (eventsByDay[d.getDate()] = eventsByDay[d.getDate()] || []).push({ ...ev, _date: d });
      }
    }

    const MAX_TITLES_PER_DAY = 3;
    let gridHtml = dows.map((d) => `<div class="jwp-calendar-dow">${d}</div>`).join("");
    for (let i = 0; i < firstDow; i++) gridHtml += `<div class="jwp-calendar-day jwp-empty"></div>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const dayEvents = eventsByDay[day];
      const cls = `jwp-calendar-day${isToday(day) ? " jwp-today" : ""}${dayEvents ? " jwp-has-events" : ""}`;
      let inner = `<div class="jwp-calendar-day-num">${day}</div>`;
      if (dayEvents) {
        const sorted = dayEvents.slice().sort((a, b) => a._date - b._date);
        inner += sorted.slice(0, MAX_TITLES_PER_DAY)
          .map((ev) => `<div class="jwp-calendar-day-event">${ev.summary || "(untitled)"}</div>`).join("");
        if (sorted.length > MAX_TITLES_PER_DAY) {
          inner += `<div class="jwp-calendar-day-more">+${sorted.length - MAX_TITLES_PER_DAY} more</div>`;
        }
      }
      gridHtml += `<div class="${cls}">${inner}</div>`;
    }
    this._els.calendarModalGrid.innerHTML = gridHtml;
  }

  _renderCamModal() {
    const hass = this._hass;
    const eid = this._activeCamera;
    const s = eid && hass.states[eid];
    if (s && s.state !== "unavailable") {
      this._mountCamView(this._els.camModalImg, eid, "contain");
    } else {
      this._unmountCamView(this._els.camModalImg);
    }
    this._els.camModalName.textContent = s ? this._friendlyName(eid, s).toUpperCase() : "";
    const multiCam = this._config.cameras.length > 1 ? "flex" : "none";
    this._els.camModalPrev.style.display = multiCam;
    this._els.camModalNext.style.display = multiCam;
  }

  // Tesla hologram popup. The card (and its WebGL context) only exists while open —
  // the tablet already runs one context for the 3D plan.
  async _openTesla() {
    if (!this._config.tesla || this._teslaOpen) return;
    this._teslaOpen = true;
    this._els.teslaModal.classList.add("jwp-open");
    this._teslaIdle();
    await customElements.whenDefined("tesla-3d-card");
    if (!this._teslaOpen || this._teslaCard) return;
    const card = document.createElement("tesla-3d-card");
    card.setConfig({ ...this._config.tesla, hologram: true });
    card.hass = this._hass;
    this._teslaCard = card;
    this._els.teslaModalBody.appendChild(card);
  }

  _teslaIdle() {
    clearTimeout(this._teslaTimer);
    if (this._teslaOpen) this._teslaTimer = setTimeout(() => this._closeTesla(), 5 * 60 * 1000);
  }

  _closeTesla() {
    clearTimeout(this._teslaTimer);
    this._teslaOpen = false;
    this._els.teslaModal.classList.remove("jwp-open");
    if (this._teslaCard) this._teslaCard.destroy();
    this._teslaCard = null;
  }

  disconnectedCallback() {
    if (this._teslaOpen) this._closeTesla();
    this._asstStop();
    clearInterval(this._tickTimer);
    clearInterval(this._typeTimer);
    clearTimeout(this._asstFoldTimer);
    if (this._els) {
      this._unmountCamView(this._els.cam);
      this._unmountCamView(this._els.camModalImg);
    }
  }

  // NeonPlan background + Omarchy action choreography -----------------------
  async _initPlanCard() {
    try {
      await customElements.whenDefined("neonplan3d-card");
      if (!this._els || this._planCard) return;
      const card = document.createElement("neonplan3d-card");
      card.setConfig({
        type: "custom:neonplan3d-card",
        fill: true,
        controls_hidden: true,
        floor_thumbs: false,
        room_panel: false,
        fullscreen_button: false,
        quality: "low",
      });
      card.style.cssText = "display:block;width:100%;height:100%;--ha-card-background:transparent;--card-background-color:transparent";
      if (this._hass) card.hass = this._hass;
      this._els.planBg.appendChild(card);
      this._planCard = card;
      await this._loadPlanIndex();
    } catch (err) {
      console.warn("JARVIS: NeonPlan background unavailable", err);
    }
  }

  _actionSubscribe(hass) {
    if (this._actionUnsub || this._actionPending || !hass?.connection) return;
    this._actionPending = true;
    hass.connection.subscribeEvents((ev) => this._actionEvent(ev.data || {}), "call_service")
      .then((unsub) => { this._actionUnsub = unsub; this._actionPending = false; })
      .catch(() => { this._actionPending = false; });
  }

  async _loadPlanIndex() {
    if (!this._hass || this._planLoading) return;
    this._planLoading = true;
    try {
      const [plan, entities, devices] = await Promise.all([
        this._hass.callWS({ type: "neonplan3d/building/get" }),
        this._hass.callWS({ type: "config/entity_registry/list" }).catch(() => []),
        this._hass.callWS({ type: "config/device_registry/list" }).catch(() => []),
      ]);
      this._planBuilding = plan.building;
      this._planTargets = new Map();
      this._planRoomsByArea = new Map();
      const deviceArea = new Map(devices.map((d) => [d.id, d.area_id]));
      const entityArea = new Map(entities.map((e) => [e.entity_id, e.area_id || deviceArea.get(e.device_id) || null]));
      const inside = (p, poly) => {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i], c = poly[j];
          if (((a[1] > p[1]) !== (c[1] > p[1])) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / ((c[1] - a[1]) || 1e-9) + a[0]) hit = !hit;
        }
        return hit;
      };
      const center = (room) => ({
        x: room.points.reduce((n, p) => n + p[0], 0) / room.points.length,
        z: room.points.reduce((n, p) => n + p[1], 0) / room.points.length,
      });
      const roomTargets = new Map();
      for (const floor of plan.building.floors) {
        for (const room of floor.rooms) {
          const c = center(room);
          const xs = room.points.map((p) => p[0]);
          const zs = room.points.map((p) => p[1]);
          const diagonal = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
          const target = {
            kind: "room",
            floorId: floor.id,
            roomId: room.id,
            x: c.x,
            z: c.z,
            y: (floor.elevation || 0) + 1.4,
            radius: Math.max(13, Math.min(18, diagonal * 1.5 + 6)),
          };
          roomTargets.set(room.id, target);
          if (room.area_id) this._planRoomsByArea.set(room.area_id, target);
          for (const id of room.panel || []) this._planTargets.set(id, { ...target, kind: "device", entity: id });
          const climate = room.climate || {};
          for (const id of Object.values(climate)) if (id && id !== "none") this._planTargets.set(id, { ...target, kind: "device", entity: id });
        }
        const locate = (x, z) => floor.rooms.find((r) => inside([x, z], r.points));
        for (const p of floor.placements || []) {
          const room = locate(p.x, p.z);
          const roomTarget = room && roomTargets.get(room.id);
          this._planTargets.set(p.entity_id, roomTarget
            ? { ...roomTarget, kind: "device", entity: p.entity_id }
            : { kind: "device", floorId: floor.id, roomId: null, x: p.x, z: p.z, y: p.y ?? 1.25, radius: 15, entity: p.entity_id });
        }
        for (const f of floor.furniture || []) {
          const ids = [f.entity, f.state_entity, f.color_entity, f.power, f.status].filter((x) => x && x !== "none");
          const room = locate(f.x, f.z);
          const roomTarget = room && roomTargets.get(room.id);
          for (const id of ids) this._planTargets.set(id, roomTarget
            ? { ...roomTarget, kind: "device", entity: id }
            : { kind: "device", floorId: floor.id, roomId: null, x: f.x, z: f.z, y: (f.mount_y ?? 0) + Math.max(.35, f.h || .5), radius: 15, entity: id });
        }
      }
      for (const [id, area] of entityArea) {
        // An explicit HA area is authoritative. This also resolves entities
        // represented by several furniture pieces (for example an LED strip),
        // where the last physical piece used to choose the wrong room.
        if (area && this._planRoomsByArea.has(area)) {
          const room = this._planRoomsByArea.get(area);
          this._planTargets.set(id, { ...room, kind: "device", entity: id });
        }
      }
    } catch (err) {
      console.warn("JARVIS: could not index NeonPlan", err);
    } finally {
      this._planLoading = false;
    }
  }

  _findPlanPanel() {
    const walk = (node) => {
      if (!node) return null;
      // The dashboard integration uses <neonplan3d-panel>, while the embedded
      // Lovelace card owns <fp3d-view3d> directly. Both expose fire()/goTo().
      if (node.localName === "neonplan3d-panel" || node.localName === "fp3d-view3d") return node;
      const roots = [node.shadowRoot, node].filter(Boolean);
      for (const root of roots) for (const child of root.children || []) {
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(this._planCard);
  }

  _actionEvent(data) {
    if (!this._asstState || !this._planTargets) return;
    const raw = data.service_data?.entity_id ?? data.target?.entity_id;
    const ids = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",").map((x) => x.trim()) : [];
    const id = ids.find((x) => this._planTargets.has(x));
    const areaRaw = data.service_data?.area_id ?? data.target?.area_id;
    const areas = Array.isArray(areaRaw) ? areaRaw : typeof areaRaw === "string" ? [areaRaw] : [];
    const area = areas.find((x) => this._planRoomsByArea?.has(x));
    if (!id && !area) return;
    const target = id ? this._planTargets.get(id) : this._planRoomsByArea.get(area);
    const friendly = id ? (this._hass?.states[id]?.attributes?.friendly_name || id.split(".")[1].replaceAll("_", " ")) : "room";
    const service = String(data.service || "").replaceAll("_", " ");
    this._els.asstAction.textContent = `${service} · ${friendly}`;
    this._focusAction(target);
  }

  _frameWholeHouseWide(resetFloor = false) {
    const panel = this._findPlanPanel();
    if (!panel) return;
    clearTimeout(this._wideFrameTimer);
    if (resetFloor) panel.fire?.("floor-tap", { floorId: null });
    // Use one deliberate camera flight. Triggering floor-tap at startup also
    // launched NeonPlan's automatic fit first, producing a visible second jump.
    this._wideFrameTimer = setTimeout(() => {
      const livePanel = this._findPlanPanel();
      // currentView() intentionally returns a serializable plain target. The
      // renderer's flyTo() requires its native Vector3 (with clone()), so use
      // getView() here instead.
      const view = livePanel?.viewer?.getView?.() || livePanel?.viewer?.controls?.view || {};
      const cameraTarget = view.target?.clone?.();
      if (!cameraTarget) return;
      // Establishing shot: center the complete building, view it from the
      // opposite front corner, and lower the elevation for a more horizontal,
      // architectural three-quarter perspective.
      cameraTarget.set(5.32, 2.0, 8.5);
      livePanel?.viewer?.flyTo?.({
        ...view,
        radius: 42,
        theta: 0.82,
        phi: 1.02,
        target: cameraTarget,
      }, 650);
    }, resetFloor ? 35 : 90);
  }

  _focusAction(target) {
    const seq = (this._planFocusSeq = (this._planFocusSeq || 0) + 1);
    const current = () => seq === this._planFocusSeq && !!this._asstState;
    const panel = this._findPlanPanel();
    if (!panel) { setTimeout(() => current() && this._focusAction(target), 300); return; }
    const card = this._planCard;
    // One tablet-safe cinematic arc: whole house -> relevant floor -> orbit
    // toward the requested corner -> whole house at the original angle.
    if (card) {
      card._explode = true;
      card._orbit = false;
      card.requestUpdate?.();
    }
    setTimeout(() => {
      if (!current()) return;
      panel.fire?.("floor-tap", { floorId: target.floorId });
    }, 60);
    setTimeout(() => {
      if (!current()) return;
      const view = panel.viewer?.getView?.() || panel.viewer?.controls?.view || {};
      const cameraTarget = view.target?.clone?.();
      if (!cameraTarget) return;
      const houseX = 5.32, houseZ = 8.5;
      const dx = target.x - houseX, dz = target.z - houseZ;
      const cornerTheta = Math.hypot(dx, dz) > 1
        ? Math.atan2(dx, dz)
        : 0.82;
      // Bias toward the requested area without closing in on a single object.
      cameraTarget.set(
        houseX + dx * .58,
        target.y,
        houseZ + dz * .58,
      );
      panel.viewer?.flyTo?.({
        ...view,
        radius: 26,
        theta: cornerTheta,
        phi: .94,
        target: cameraTarget,
      }, 1500);
    }, 110);
    setTimeout(() => {
      if (current()) this._frameWholeHouseWide(true);
    }, 2650);
  }

  // ---- Omarchy AI on the room speaker ---------------------------------------
  // omarchy-ai fires the Home Assistant event `omarchy_satellite` only for a
  // conversation through the Voice PE: {state: "listening"}, {state: "speaking",
  // level: 0..1} ten times a second while she talks, {state: "idle"} at the end.
  // The state is repeated every few seconds, so 15 s without an event means the
  // conversation (or the assistant) is gone and the command panel returns.
  _asstSubscribe(hass) {
    if (this._asstUnsub || this._asstPending || !hass || !hass.connection) return;
    this._asstPending = true;
    hass.connection
      .subscribeEvents((ev) => this._asstEvent(ev.data || {}), "omarchy_satellite")
      .then((unsub) => { this._asstUnsub = unsub; this._asstPending = false; })
      .catch(() => { this._asstPending = false; });
  }

  _asstStop() {
    if (this._asstUnsub) { this._asstUnsub(); this._asstUnsub = null; }
    if (this._qUnsub) { this._qUnsub(); this._qUnsub = null; }
    clearInterval(this._qPrune);
    this._qPrune = null;
    if (this._actionUnsub) { this._actionUnsub(); this._actionUnsub = null; }
    clearInterval(this._asstTimer);
    clearTimeout(this._asstExpire);
    clearTimeout(this._wideFrameTimer);
    this._asstTimer = null;
    this._asstState = null;
  }

  _asstEvent(data) {
    if (!this._built || !this._els || !this._els.asstViz) return;
    const state = ["speaking", "listening", "processing"].includes(data.state) ? data.state : null;
    this._asstSet(state);
    if (!state) return;
    if (state === "speaking" && typeof data.level === "number") {
      this._asstLevels.push(Math.max(0, Math.min(1, data.level)));
      if (this._asstLevels.length > 26) this._asstLevels.shift();
      this._asstLevelAt = Date.now();
    } else if (state !== "speaking") {
      this._asstLevels = [];
    }
    this._asstDraw();
  }

  _asstSet(state) {
    const { clockpanel } = this._els;
    clearTimeout(this._asstExpire);
    if (!state) {
      if (!this._asstState) return;
      this._asstState = null;
      this._planFocusSeq = (this._planFocusSeq || 0) + 1;
      clearInterval(this._asstTimer);
      this._asstTimer = null;
      clockpanel.classList.remove("jwp-asst-active");
      clearTimeout(this._asstFoldTimer);
      this._asstFoldTimer = setTimeout(() => {
        this._els.root?.classList.remove("jwp-omarchy-active");
        if (this._els.asstAction) this._els.asstAction.textContent = "";
        if (this._planCard) {
          this._planCard._orbit = false;
          this._planCard._explode = true;
          this._planCard.requestUpdate?.();
        }
        requestAnimationFrame(() => {
          const panel = this._findPlanPanel();
          panel?.fire?.("floor-tap", { floorId: null });
          panel?.resetView?.();
        });
      }, 1150);
      return;
    }
    this._asstExpire = setTimeout(() => this._asstSet(null), 15000);
    if (!this._asstState) {
      this._asstLevels = [];
      clearTimeout(this._asstFoldTimer);
      if (this._planCard) {
        // The card is already left exploded while hidden, so the opening frame
        // appears with clearly separated floors and does not need an expensive
        // separation transition on the tablet.
        this._planCard._explode = true;
        this._planCard._orbit = false;
        this._planCard.requestUpdate?.();
      }
      this._els.root?.classList.add("jwp-omarchy-active");
      setTimeout(() => this._asstState && this._frameWholeHouseWide(), 90);
      if (this._els.asstAction) this._els.asstAction.textContent = "Awaiting action";
      clockpanel.classList.add("jwp-asst-active");
      this._asstTimer = setInterval(() => this._asstDraw(), 110);
    }
    this._asstState = state;
  }

  // ---- Questions background tasks wait on ------------------------------------
  // omarchy-ai's satellite_state_command program fires `omarchy_question`:
  // {question: "open", id, text, speaker} for each question a task waits on
  // (again every minute while it waits), then {question: "answered" |
  // "withdrawn", id}. A question not repeated for 3 minutes is gone (the
  // assistant stopped). A tap asks omarchy-ai (config omarchy_ask) to have
  // her ask it on a speaker, so it is answered out loud.
  _qSubscribe(hass) {
    if (this._qUnsub || this._qPending || !hass || !hass.connection) return;
    this._qPending = true;
    hass.connection
      .subscribeEvents((ev) => this._qEvent(ev.data || {}), "omarchy_question")
      .then((unsub) => { this._qUnsub = unsub; this._qPending = false; })
      .catch(() => { this._qPending = false; });
    if (!this._qPrune) {
      this._qPrune = setInterval(() => {
        const now = Date.now();
        let changed = false;
        for (const [id, q] of this._questions || []) {
          if (now - q.at > 180000) { this._questions.delete(id); changed = true; }
        }
        if (changed) this._qRender();
      }, 30000);
    }
  }

  _qDismissedIds() {
    if (!this._qDismissed) {
      let ids = [];
      try { ids = JSON.parse(localStorage.getItem("jwp-dismissed-questions") || "[]"); } catch (_) {}
      this._qDismissed = new Set(Array.isArray(ids) ? ids.filter(id => typeof id === "string") : []);
    }
    return this._qDismissed;
  }

  _qDismiss() {
    const { first } = this._qCurrent();
    if (!first) return;
    const ids = this._qDismissedIds();
    ids.add(first.id);
    // Bound local storage; each new question has its own id.
    while (ids.size > 500) ids.delete(ids.values().next().value);
    try { localStorage.setItem("jwp-dismissed-questions", JSON.stringify([...ids])); } catch (_) {}
    this._questions.delete(first.id);
    this._qHintUntil = 0;
    this._qRender();
  }

  _qEvent(data) {
    if (!data.id || this._qDismissedIds().has(data.id)) return;
    this._questions = this._questions || new Map();
    if (data.question === "open" && data.text) {
      const known = this._questions.get(data.id);
      this._questions.set(data.id, { id: data.id, text: String(data.text), speaker: data.speaker || "",
                                     at: Date.now(), since: known ? known.since : Date.now() });
    } else if (data.question === "answered" || data.question === "withdrawn") {
      this._questions.delete(data.id);
    }
    this._qRender();
  }

  _qCurrent() {
    const all = [...(this._questions || new Map()).values()].sort((a, b) => a.since - b.since);
    return { first: all[0] || null, more: Math.max(0, all.length - 1) };
  }

  _qRender() {
    if (!this._els || !this._els.qBanner) return;
    const { first, more } = this._qCurrent();
    this._els.qBanner.classList.toggle("jwp-q-on", !!first);
    if (!first) return;
    this._els.qText.textContent = first.text;
    if (Date.now() > (this._qHintUntil || 0)) {
      const tap = this._config.omarchy_ask ? "Tap to answer it out loud" : "Answer it on your phone";
      this._els.qHint.textContent = tap + (more ? `  ·  +${more} more waiting` : "");
    }
  }

  _qHintFor(text, ms) {
    this._qHintUntil = Date.now() + ms;
    if (this._els && this._els.qHint) this._els.qHint.textContent = text;
    clearTimeout(this._qHintTimer);
    this._qHintTimer = setTimeout(() => { this._qHintUntil = 0; this._qRender(); }, ms + 50);
  }

  async _qTap() {
    const { first } = this._qCurrent();
    const ask = this._config.omarchy_ask;
    if (!first) return;
    if (!ask || !ask.url || !ask.token) { this._qHintFor("Answer it on your phone", 4000); return; }
    this._qHintFor("Asking on the speaker…", 10000);
    try {
      // Plain text: a simple request, no CORS preflight.
      const response = await fetch(String(ask.url).replace(/\/+$/, "") + "/question/ask", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ token: ask.token, id: first.id, speaker: ask.speaker || undefined }),
      });
      const answer = await response.json().catch(() => ({}));
      this._qHintFor(response.ok ? "She is asking it on the speaker: answer out loud"
                                 : (answer.message || "The assistant did not take it"), 7000);
    } catch (e) {
      this._qHintFor("Could not reach the assistant", 7000);
    }
  }

  // The same look as the assistant's desktop overlay: mostly braille texture,
  // some solid bars, a rare glitch glyph; green while she listens, blue while
  // she speaks.
  _asstDraw() {
    const { asstLine, asstLabel } = this._els;
    if (!this._asstState || !asstLine) return;
    const COLUMNS = 26;
    const blocks = " \u2581\u2582\u2583\u2584\u2585\u2586\u2587\u2588";
    const braille = ["\u2800", "\u2801", "\u2803", "\u2807", "\u2847", "\u284f", "\u285f", "\u287f", "\u28ff"];
    const glitch = "\u2593\u2592\u2591\u2573\u2503\u254e";
    const idleChar = () => (Math.random() < 0.22 ? "\u2802" : Math.random() < 0.12 ? "\u2801" : " ");
    let line = "";
    if (this._asstState === "speaking") {
      // Between level events (or if they stop) the wave falls instead of freezing.
      if (Date.now() - (this._asstLevelAt || 0) > 250 && this._asstLevels.length) {
        this._asstLevels.push(this._asstLevels[this._asstLevels.length - 1] * 0.55);
        if (this._asstLevels.length > COLUMNS) this._asstLevels.shift();
      }
      for (let i = this._asstLevels.length; i < COLUMNS; i++) line += idleChar();
      for (const level of this._asstLevels) {
        const idx = Math.max(0, Math.min(8, Math.round(level * 8)));
        const r = Math.random();
        if (r < 0.04 && idx > 0) line += glitch.charAt(Math.floor(Math.random() * glitch.length));
        else if (r < 0.62) line += braille[idx];
        else line += blocks.charAt(idx);
      }
    } else {
      for (let i = 0; i < COLUMNS; i++) line += idleChar();
    }
    const color = this._asstState === "speaking" ? "#4493f8" : this._asstState === "processing" ? "#e3b341" : "#3fb950";
    asstLine.textContent = line;
    asstLine.style.color = color;
    asstLine.style.textShadow = "0 0 14px " + color;
    asstLabel.textContent = this._asstState === "speaking" ? "OMARCHY" : this._asstState === "processing" ? "THINKING" : "LISTENING";
    asstLabel.style.color = color;
    if (this._els.asstDockLine) {
      this._els.asstDockLine.textContent = line;
      this._els.asstDockLine.style.color = color;
      this._els.asstDockLine.style.textShadow = "0 0 18px " + color;
      this._els.asstDockLabel.textContent = asstLabel.textContent;
      this._els.asstDockLabel.style.color = color;
    }
  }

  static getStubConfig() {
    return {
      lights: [],
      climate: [],
      scenes: [],
      nav: [],
    };
  }
}

customElements.define("jarvis-wall-panel", JarvisWallPanel);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "jarvis-wall-panel",
  name: "JARVIS Wall Panel",
  description: "Futuristic full-screen home control panel",
});
