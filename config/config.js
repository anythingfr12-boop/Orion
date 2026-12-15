// config/config.js  —  Central Configuration
// To switch any emoji to animated: replace the value with '<a:name:ID>' or '<:name:ID>'
'use strict';

module.exports = {

  // Presence (online/idle/dnd) needs a PRIVILEGED intent that Discord reviews for bots in 100+ servers. Off by default.
  USE_PRESENCE: String(process.env.PRESENCE_INTENT).toLowerCase() === 'true',
  BOT_NAME: process.env.BOT_NAME || 'Orion',

  COLORS: {
    DEFAULT:  0x5865F2,
    SUCCESS:  0x57F287,
    ERROR:    0xED4245,
    WARN:     0xFEE75C,
    INFO:     0x5865F2,
    LOG:      0xEB459E,
    GOLD:     0xFFD700,
    PAUSED:   0xFFA500,
    TICKET:   0x00B0F4,
    GIVEAWAY: 0xF47FFF,
    XP:       0x43B581,
    MOD:      0xFF6B6B,
    UTILITY:  0x6C5CE7,
    SERVER:   0x2D3436,
    LEVEL:    0xF8C300,
  },

  EMOJIS: {
    // ── Status ─────────────────────────────────────────────────────
    success:        '<a:success:1489156840246743130>',
    error:          '<a:cross_cross:1489164393496313867>',
    warn:           '<a:warningg:1489168824380030986>',
    info:           '<a:infoo:1489169406603821190>',
    loading:        '<a:loading2:1492470827449581699>',

    // ── Moderation ─────────────────────────────────────────────────
    mod:            '<a:moderation:1489170398565372024>',
    ban:            '<a:BAN:1492471619203891230>',
    kick:           '<:Kick:1405949456393834537>',
    mute:           '<a:mute_mute:1489171197768761345>',
    unmute:         '<:unlocked:1489182860022779914>',
    warn_mod:       '<a:warningg:1489168824380030986>',
    lock:           '<:locked12:1489166863471607848>',
    unlock:         '<:unlocked:1489182860022779914>',
    hide:           '<:locked12:1489166863471607848>',
    unhide:         '<:unlocked:1489182860022779914>',
    unban:          '<:unlocked:1489182860022779914>',
    clearwarn:      '<a:cross_cross:1489164393496313867>',

    // ── Giveaway ───────────────────────────────────────────────────
    giveaway:       '<a:party_cell:1129413445037588549>',
    trophy:         '<a:trophy2:1489168520418820249>',
    crown:          '<a:crowniii:1489718340061626521>',
    ticket_gwy:     '<a:party_cell:1129413445037588549>',
    gift:           '<a:party_cell:1129413445037588549>',     // swap → your gift animated emoji
    gwy_enter:      '<a:success:1489156840246743130>',        // swap → join giveaway emoji
    gwy_log:        '<a:Zlogo:1489181548963037194>',          // swap → giveaway log emoji

    // ── XP / Levels ────────────────────────────────────────────────
    xp:             '<a:crowniii:1489718340061626521>',
    rank:           '<a:FG_CyanFireCrown:1489183613852581938>',
    levelup:        '<a:firestreak:1489180051961548931>',
    level_channel:  '<a:firestreak:1489180051961548931>',     // swap → level channel emoji
    level_badge:    '<a:levelup:1492472279458906275>', // swap → level badge emoji
    reward:         '<a:LevelUp:1492472158436458628>',         // swap → reward/role emoji
    star:           '<a:starss:1489180398004076597>',
    sparkle:        '<a:sparkles_sparkles:1489700919758164111>',
    fire:           '<a:firestreak:1489180051961548931>',
    gold:           '<a:trophy2:1489168520418820249>',
    silver:         '<a:starss:1489180398004076597>',
    bronze:         '<a:firestreak:1489180051961548931>',
    pos1:           '<a:trophy2:1489168520418820249>',
    pos2:           '<a:starss:1489180398004076597>',
    pos3:           '<a:firestreak:1489180051961548931>',
    // ── Utility ────────────────────────────────────────────────────
    config:         '<a:config:1489181998164738168>',
    ping:           '<a:pingg:1492458084206121012>',
    help:           '<:Rule_Book:1489178646894870601>',
    clock:          '<a:SandClock:1489177537195020349>',
    shield:         '<a:shieldd:1489177051138101274>',
    log:            '<a:Zlogo:1489181548963037194>',
    user:           '<a:users:1492469322000633936>',
    server:         '<a:servers:1492473183377297490>',
    avatar:         '<a:avatar:1492469458072244264>',
    members:        '<a:join_join:1489167700961005669>',
    boost:          '<a:sparkless:1147110644211011664>',
    calendar:       '<a:calendario:1492453768455917588>',
    online:         '<:online:859883932647686156>',
    id:             '<:ID:1492455146922442872>',
    link:           '<a:link1:1492455541522563103>',
    pencil:         '<a:pencil1:1492455922650316950>',
    robot:          '<a:robots:1492456233289125899>',
    channel:        '<a:3_message:1492456498440437780>',
    pin:            '<a:Pin:1492457245013966869>',
    voice:          '<:voice:1492457680520876152>',
    category:       '<:Category:1492458329182830732>',

    // ── Member Events ──────────────────────────────────────────────
    join:           '<a:join_join:1489167700961005669>',
    leave:          '<a:leave_leave:1489167985586475018>',
    edit:           '<a:pencil1:1492455922650316950>',
    delete:         '<a:Deletedicon:1489181179008782346>',
    role:           '<:role:1489180700115730432>',

    // ── Giveaway / message-counter emojis ───────────────────────────
    // Replace any value with an animated emoji such as '<a:name:123456789012345678>'.
    book:           '<:Rule_Book:1489178646894870601>',   // used in a select-menu placeholder (unicode only there)
    drop:           '<a:Blue_lightening:1536369335751409668>',   // giveaway drops (also used inside a button label → keep unicode)
    elig_fail:      '<a:cross_cross:1489164393496313867>',   // "you can't enter" line
    elig_pass:      '<a:success:1489156840246743130>',   // "you can enter" line
    keyboard:       '⌨️',
    live:           '<a:Online:1492454450164404386>',
    msg_id:         '<:ID:1492455146922442872>',
    paused:         '<a:warningg:1489168824380030986>',
    requirements:   '<:Rule_Book:1489178646894870601>',

    // ── Dashboard / access keys / automod / anti-raid  (re-use your existing emojis) ──
    // Change any of these to another emoji (animated ones work: '<a:name:123456789012345678>').
    dash_shield:    '<:DefenceAura:1536703504083718185>',   // dashboard / generic
    dash_shield_key:'<a:reopen:1492463198245486782>',   // access-key embeds
    dash_key:       '<:unlock~1:1536377645720141825>',   // key used / key issued
    dash_lock:      '<:lck:1536377452396552335>',   // throttled / locked
    dash_revoked:   '<:ayden_blocked:1536686983043223694>',   // revoked key
    dash_active:    '<a:mate_online:1580816846301569227>',   // active key
    dash_expired:   '<a:warningblue:1569456038946537477>',   // expired key
    dash_ok:        '<a:verifies:1492466492913090632>',   // success lines
    dash_warning:   '<a:danger:1536377151056646145>',   // warning lines
    dash_automod:   '<a:users:1536706530517188658>',   // automod log title
    dash_link:      '<a:link1:1492455541522563103>',   // link buttons
    dash_prev:      '<a:dc_left_arrow:1536714022345506936>',   // page back button
    dash_next:      '<a:arrow_right~1:1536713476356177981>',   // page forward button
    dash_refresh:   '<a:Loading_:1492470874178195486>',   // refresh button

    // ── NEW emojis added in this update — no animated version existed yet ───────
    // Swap any value for an animated emoji whenever you like.
    nav_first:      '⏮',     nav_prev:   '◀️',     nav_next:   '▶️',     nav_last:   '⏭',   // paging buttons
    yes:            '✅',     no:         '❌',                                             // Yes / No values
    palette:        '🎨',     bitrate:    '🎵',     terms:      '📄',     unknown:    '❓',
    status_idle:    '<:ayden_idle:1582262807037218866>',     status_dnd: '<:ayden_blocked:1536686983043223694>',     status_offline: '<:ayden_offline:1582263745948946545>',
    softban:        '🪃',
    eb_footer: '🔖',  eb_image: '🌄',  eb_thumb: '🖼️',  eb_send: '📤',  eb_add: '➕',   // /embedbuilder buttons
    ch_text:        '📝',     ch_announce:'📢',     ch_stage:   '🎙️',    ch_forum:   '💬',  ch_thread: '🧵',  ch_private: '🔒',
    badge_staff:    '<:ayden_admin:1582263109152800918>',    badge_partner: '🤝',  badge_hypesquad: '⚡', badge_house: '🏠',  badge_bug: '🐛',  badge_bug_gold: '🐛',
    badge_botdev:   '<:ayden_developer:1582263363906445402>',     badge_activedev: '<:ayden_admin:1582263109152800918>', badge_supporter: '<:support:1492461446855004171>', badge_mod: '<:admin:1536706497180860456>',
    autoresponder:  '<:Mail:1536716419167682630>',     antiraid:   '<a:danger:1536377151056646145>',     customcmd:  '✨',     dashboard:  '<:DefenceAura:1536703504083718185>',   delete_all: '<a:loading2:1492470827449581699>',

    // ── Ticket ─────────────────────────────────────────────────────
    ticket:         '<a:ticketss:1492458801503404074>',
    claim:          '<a:success:1489156840246743130>',
    close:          '<a:cross_cross:1489164393496313867>',
    transfer:       '<a:transfer_star:1492462177150435479>',
    support:        '<:support:1492461446855004171>',
    donate:         '<a:donate:1492462548543340665>',
    partner:        '<a:Partner:1492462745277169716>',
    report:         '<a:report:1492465075653574726>',
    staff:          '<a:shieldd:1489177051138101274>',
    reopen:         '<a:reopen:1492463198245486782>',
    add_user:       '<:UserAdd:1492464660333465640>',
    remove_user:    '<:removeUser:1492466939304480838>',
    transcript:     '<a:transcript:1492465062261030912>',
    rename:         '<a:pencil1:1492455922650316950>',
    ticket_log:     '<a:Zlogo:1489181548963037194>',

    // ── Numbers / Positions ────────────────────────────────────────
    number:         '<a:numbers:1492465774693056583>',
    hash:           '<a:hashtag:1492465975918858302>',

    // ── Extra ──────────────────────────────────────────────────────
    messages:       '<a:3_message:1492456498440437780>',
    invite:         '<a:invite:1492469801245872128>',
    owner:          '<a:FG_CyanFireCrown:1489183613852581938>',
    verified:       '<a:verifies:1492466492913090632>',
    unverified:     '<a:not_verified:1492469432742838315>',
    premium:        '<a:premium:1492461697875837048>',
    level_badge:    '<a:FG_CyanFireCrown:1489183613852581938>',
    reward:         '<a:trophy2:1489168520418820249>',
    slowmode:       '<:slowmode:1492468365908901979>',
    nuke:           '<a:NUKE:1492468661397753956>',
    note:           '<a:transcript:1492465062261030912>',
    search:         '<a:Loading_:1492470874178195486>',
  },

  // ── XP system ─────────────────────────────────────────────────────────────
  XP: {
    MIN_PER_MSG:     15,
    MAX_PER_MSG:     40,
    MSG_COOLDOWN:    60_000,
    BOT_REPLY_MULT:  0.5,
  },

  // ── Cooldowns (ms) ────────────────────────────────────────────────────────
  COOLDOWNS: {
    DEFAULT:  3_000,
    MOD:      2_000,
    CONFIG:   5_000,
    XP:       3_000,
    GIVEAWAY: 5_000,
    TICKET:   10_000,
    UTILITY:  5_000,
  },

  LB_PAGE_SIZE:       10,
  DAILY_RESET_HOUR:   0,
  WEEKLY_RESET_DAY:   1,
  WEEKLY_RESET_HOUR:  0,
  MUTE_ROLE_NAME:     'muted',

  // ── Default GIF / banner fallbacks ────────────────────────────────────────
  // IMPORTANT: Must be a DIRECT image/GIF link (ending in .gif / .png / .jpg).
  // Tenor page URLs (tenor.com/view/...) do NOT work — use media.tenor.com links.
  // Example: https://media.tenor.com/xxxx/filename.gif
  // Set to null to show no image until one is configured.
  DEFAULT_TICKET_GIF:   'https://media1.tenor.com/PKvHN55kv1EAAAAd/mega-rayquaza-rayquaza.gif',
  DEFAULT_GIVEAWAY_GIF: 'https://media1.tenor.com/PKvHN55kv1EAAAAd/mega-rayquaza-rayquaza.gif',
};

// ── Optional emoji remap: written by `npm run emojis:migrate` (copies your custom emojis to this bot) ──
try {
  const EMOJIS = module.exports.EMOJIS;
  const map = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'emoji-map.json'), 'utf8'));
  for (const [key, val] of Object.entries(EMOJIS)) {
    const m = /^<a?:\w+:(\d+)>$/.exec(String(val).trim());
    if (m && map[m[1]]) EMOJIS[key] = map[m[1]];
  }
} catch { /* no map yet */ }
