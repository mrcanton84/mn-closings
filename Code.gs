/**
 * Minnesota School Closings Map
 * Lives inside a Google Sheet (Extensions > Apps Script).
 * Run setup() once, then deploy as a web app. See the "Closings Map" menu in the Sheet.
 */
const CONFIG = {
  TITLE: 'Minnesota School Closings Map',
  TZ: 'America/Chicago',
  FEED_NAME: 'FOX 9',
  FEED_URL: 'https://media.foxtv.com/kmsp/closings/closings.html',
  BOUNDARY_URL: 'https://arcgis.metc.state.mn.us/arcgis/rest/services/LPH/Administrative_GDRS/FeatureServer/1/query',
  REFRESH_MINUTES: 5 // must be 1, 5, 10, 15 or 30
};

const TABS = {
  OVERRIDES: 'Overrides', DAYS_OFF: 'Days off', CALENDARS: 'Calendars', AUTO: 'Auto days off', ALIASES: 'Aliases', UNMATCHED: 'Unmatched',
  HISTORY: 'History', DISTRICTS: 'Districts', RECORD: 'Daily record', GEO: '_Boundaries', STATE: '_State'
};

const RECORD_HEADERS = ['Date', 'District ID', 'District', 'Status', 'Details', 'Source', 'How it changed', 'Also listed'];

const STATUS_LABELS = ['Closed', 'E-learning', 'Late start', 'Early dismissal', 'Activities', 'Other', 'Open'];

// Names stations may use that differ from the state's official name. Add more in the Aliases tab.
const DEFAULT_ALIASES = [
  ['STMA', 'St. Michael-Albertville'], ['STMA Schools', 'St. Michael-Albertville'],
  ['Burnsville', 'Burnsville-Eagan-Savage'], ['Rosemount', 'Rosemount-Apple Valley-Eagan'],
  ['West St. Paul', 'West St. Paul-Mendota Hts.-Eagan'],
  ['North St. Paul-Maplewood', 'North St. Paul-Maplewood Oakdale'],
  ['BOLD', 'Bird Island-Olivia-Lake Lillian'], ['BBE', 'Belgrade-Brooten-Elrosa'],
  ['Atwater-Cosmos-Grove City', 'A.C.G.C.'], ['ACGC', 'A.C.G.C.'],
  ['Gibbon-Fairfax-Winthrop', 'GFW'], ['BHM', 'Buffalo-Hanover-Montrose'],
  ['Buffalo', 'Buffalo-Hanover-Montrose'], ['Chaska', 'Eastern Carver County'],
  ['New Richland-Hartland-Ellendale-Geneva', 'NRHEG'], ['Russell-Tyler-Ruthton', 'RTR'],
  ['Janesville-Waldorf-Pemberton', 'Janesville-Waldorf-Pemberton'], ['JWP', 'Janesville-Waldorf-Pemberton'],
  ['Two Harbors', 'Lake Superior'], ['Norwood Young America', 'Central'],
  ['ROCORI Cold Spring', 'Rocori'], ['HLWW', 'Howard Lake-Waverly-Winsted'],
  ['DGF', 'Dilworth-Glyndon-Felton'], ['WHA', 'Walker-Hackensack-Akeley'], ['TCU', 'Tri-City United'],
  ['Sartell', 'Sartell-St. Stephen'], ['Sauk Rapids', 'Sauk Rapids-Rice'], ['Prior Lake', 'Prior Lake-Savage'],
  ['Howard Lake', 'Howard Lake-Waverly-Winsted'], ['Long Prairie', 'Long Prairie-Grey Eagle'],
  ['Waterville-Elysian-Morris', 'Waterville-Elysian-Morristown'] // as FOX 9 lists it
];

// Winter break 2026-27, first and last day off, used to fill the Days off tab the first time.
// Compiled list: minnesotaschoolcalendar.com (reviewed Nov 19, 2026). Edit the tab, not this list.
const WINTER_BREAK = {
  '2026-12-19|2027-01-03': 'Albert Lea,Austin,Big Lake,Bloomington,Columbia Heights,Delano,West St. Paul-Mendota Hts.-Eagan,Edina,Grand Rapids,Hopkins,Houston,Minneapolis,Mounds View,Orono,Proctor,Robbinsdale,Rochester,St. Cloud,St. Louis Park,White Bear Lake',
  '2026-12-22|2027-01-03': 'Richfield',
  '2026-12-23|2027-01-03': 'Alexandria,Becker,Bemidji,Brooklyn Center,Chisago Lakes,Detroit Lakes,Duluth,East Grand Forks,Eastern Carver County,Elk River,Fairmont Area,Faribault,Farmington,Fergus Falls,Foley,Fridley,Hastings,Hutchinson,Jordan,Lakeville,Little Falls,Mahtomedi,Mankato,Marshall,Monticello,Moorhead,New Ulm,North Branch,Northfield,Osseo,Princeton,Prior Lake-Savage,Red Wing,Rosemount-Apple Valley-Eagan,Saint Paul,Sauk Rapids-Rice,Shakopee,South St. Paul,St. Anthony-New Brighton,Stillwater Area,Westonka,Willmar,Winona Area',
  '2026-12-23|2027-01-04': 'Brainerd,Inver Grove Heights,Minnetonka,North St. Paul-Maplewood Oakdale,South Washington County,Stewartville,Waconia',
  '2026-12-24|2027-01-03': 'Annandale,Anoka-Hennepin,Buffalo-Hanover-Montrose,Burnsville-Eagan-Savage,Byron,Centennial,Dassel-Cokato,Eden Prairie,Forest Lake,Hermantown,Kasson-Mantorville,New Prague Area,Owatonna,Rock Ridge,Rocori,Roseville,St. Peter,Sartell-St. Stephen,Spring Lake Park,St. Francis,Thief River Falls,Tri-City United'
};
const CONFIRMED = { 'Monticello': 'District website', 'Elk River': 'District website' };

// Confirmed calendars for STMA and neighbors the calendar site does not cover. [district, first, last, reason, source]
const HAND_ROWS = [
  ['St. Michael-Albertville', '2026-12-24', '2027-01-01', 'Winter break', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-01-18', '2027-01-18', 'Teacher workshop', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-03-01', '2027-03-01', 'Teacher workshop', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-03-08', '2027-03-12', 'Spring break', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-03-26', '2027-03-26', 'No school', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-04-16', '2027-04-16', 'Teacher workshop', 'STMA academic calendar'],
  ['St. Michael-Albertville', '2027-05-31', '2027-05-31', 'Memorial Day', 'STMA academic calendar'],
  ['Rockford', '2026-12-23', '2027-01-01', 'Winter break', 'Rockford district website'],
  ['Watertown-Mayer', '2026-12-23', '2027-01-01', 'Winter break', 'Start: district website. End: educounty.net']
];

// District calendar pages on minnesotaschoolcalendar.com. STMA's neighbors come first.
const CAL_SITE = 'https://www.minnesotaschoolcalendar.com/';
const CAL_PAGES = (
  'annandale-isd-876,anoka-hennepin-schools,becker-public-school-district,big-lake-public-school-district,buffalo' +
  '-hanover-montrose-school-district,delano-public-school-district,elk-river-area-isd-728,howard-lake-waverly-win' +
  'sted-school-district,maple-lake-public-school-district,monticello-public-school-district,osseo-area-schools,pr' +
  'inceton-public-school-district,st-cloud-area-school-district,st-francis-area-schools,bloomington-public-school' +
  's,brooklyn-center-community-schools,burnsville-eagan-savage-school-district,centennial-school-district,columbi' +
  'a-heights-public-schools,rosemount-apple-valley-eagan-public-schools,district-197,eastern-carver-county-school' +
  's,eden-prairie-schools,edina-public-schools,farmington-area-public-schools,forest-lake-area-schools,fridley-pu' +
  'blic-school-district,hastings-public-schools,hopkins-public-schools,inver-grove-heights-schools,jordan-public-' +
  'schools,lakeville-area-schools,mahtomedi-public-school-district,minnetonka-public-schools,mounds-view-public-s' +
  'chools,minneapolis-public-schools,new-prague-area-schools,orono-public-school-district,prior-lake-savage-area-' +
  'schools,richfield-public-schools,robbinsdale-area-schools,roseville-area-schools,saint-paul-public-schools,nor' +
  'th-st-paul-maplewood-oakdale-school-district,shakopee-public-schools,south-st-paul-public-school-district,sout' +
  'h-washington-county-schools,spring-lake-park-schools,st-anthony-new-brighton-schools,st-louis-park-public-scho' +
  'ols,stillwater-area-public-schools,waconia-public-schools,wayzata-public-schools,westonka-public-school-distri' +
  'ct,white-bear-lake-area-schools,albert-lea-public-school-district,austin-public-schools,blooming-prairie-publi' +
  'c-schools,byron-public-schools,caledonia-public-school-district,cannon-falls-area-schools,chatfield-public-sch' +
  'ools,dover-eyota-public-school-district,faribault-public-school-district,fillmore-central-schools,goodhue-publ' +
  'ic-school-district,grand-meadow-public-school-district,hayfield-public-school-district,houston-public-schools-' +
  'isd-294,kasson-mantorville-school-district,kenyon-wanamingo-schools,kingsland-public-school-district,la-cresce' +
  'nt-hokah-school-district,lake-city-public-school-district,lanesboro-public-school-district,lewiston-altura-pub' +
  'lic-school-district,lyle-public-school-district,medford-public-school-district,northfield-public-school-distri' +
  'ct,owatonna-public-schools,pine-island-public-school-district,plainview-elgin-millville-school-district,red-wi' +
  'ng-public-school-district,rochester-public-schools,stewartville-public-schools,winona-area-public-school-distr' +
  'ict,belle-plaine-public-schools,blue-earth-area-school-district,central-public-schools,cleveland-public-school' +
  '-district,fairmont-area-schools,gibbon-fairfax-winthrop-public-schools,granada-huntley-east-chain-school-distr' +
  'ict,janesville-waldorf-pemberton-public-school-district,lake-crystal-wellcome-memorial,le-sueur-henderson-publ' +
  'ic-schools,madelia-public-school-district,mankato-area-public-schools,maple-river-school-district,new-ulm-publ' +
  'ic-school-district,nicollet-public-school-district,saint-peter-public-schools,tri-city-united-public-schools,a' +
  'cgc-public-school-district,adrian-independent-school-district-511,benson-public-schools-isd-777,buffalo-lake-h' +
  'ector-stewart-school-district,canby-public-school-district,cedar-mountain-school-district,dawson-boyd-public-s' +
  'chool-district,eden-valley-watkins-school-district,edgerton-public-school-district,fulda-public-school-distric' +
  't,glencoe-silver-lake-public-schools,heron-lake-okabena-school-district,hills-beaver-creek-school-district,hut' +
  'chinson-public-school-district,jackson-county-central-schools,lac-qui-parle-valley-schools,lakeview-school-dis' +
  'trict,lester-prairie-public-school-district,litchfield-public-schools,luverne-public-school-district,maynard-c' +
  'lara-city-raymond-school-district,marshall-public-school-district,minneota-public-schools,montevideo-public-sc' +
  'hool-district,murray-county-central-schools,new-london-spicer-school-district,ortonville-public-schools,pipest' +
  'one-area-school-district,willmar-public-schools,alexandria-public-school-district,ashby-public-school-district' +
  ',barnesville-public-school-district,battle-lake-public-school-district,bertha-hewitt-public-school-district,br' +
  'andon-evansville-public-schools,breckenridge-public-school-district,clinton-graceville-beardsley-school-distri' +
  'ct,detroit-lakes-public-school-district,dilworth-glyndon-felton-school-district,fergus-falls-public-school-dis' +
  'trict,frazee-vergas-public-school-district,hancock-public-school-district,hawley-public-school-district,hennin' +
  'g-public-school-district,lake-park-audubon-school-district,minnewaska-school-district,moorhead-area-public-sch' +
  'ools,morris-area-public-schools,new-york-mills-public-school,osakis-public-schools,parkers-prairie-public-scho' +
  'ols,pelican-rapids-public-schools,perham-dent-public-school-district,rothsay-public-school-district,sebeka-pub' +
  'lic-school-district,underwood-school-district,west-central-area-school-district,wheaton-area-public-school-dis' +
  'trict,bemidji-area-schools,east-grand-forks-public-schools,thief-river-falls-public-schools-district-564,cloqu' +
  'et-public-school-district,duluth-public-schools,grand-rapids-public-school-district,hermantown-isd-700,proctor' +
  '-public-schools,rock-ridge-public-schools,brainerd-public-schools,little-falls-community-schools,albany-area-s' +
  'chools,belgrade-brooten-elrosa-school-district,braham-public-school-district,browerville-public-school-distric' +
  't,chisago-lakes-school-district,dassel-cokato-public-schools,foley-public-schools,hinckley-finlayson-schools,h' +
  'oldingford-public-schools,isle-public-school-district,kimball-public-school-district,long-prairie-grey-eagle-s' +
  'chool-district,melrose-area-public-schools,milaca-public-schools,mora-public-schools,north-branch-area-public-' +
  'schools,ogilvie-public-school-district,onamia-public-school-district,paynesville-area-schools,pine-city-public' +
  '-school-district,rocori-public-schools,sartell-st-stephen-school-district,sauk-rapids-rice-public-schools'
).split(',');
const CAL_NAMES = { 'district-197': 'West St. Paul-Mendota Hts.-Eagan', 'maynard-clara-city-raymond-school-district': 'MACCRAY' };
const CAL_RECHECK_DAYS = 14;

/* ---------- Web app ---------- */

function doGet(e) {
  // The GitHub page asks for data only: ...exec?data=status or ...exec?data=boundaries
  const want = e && e.parameter && e.parameter.data;
  if (want === 'status' || want === 'boundaries') {
    return ContentService.createTextOutput(want === 'status' ? getStatus() : getBoundaries())
      .setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CONFIG.TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // lets Google Sites embed it
}

/** Called by the page once: district shapes as a GeoJSON string. */
function getBoundaries() {
  return readBlob_(TABS.GEO);
}

/** Called by the page every few minutes: current statuses as a JSON string. */
function getStatus() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('status');
  if (hit) return hit;
  const state = JSON.parse(readBlob_(TABS.STATE) || '{}');
  const index = buildIndex_(), today = today_();
  // Hand-entered days off come last so they win over the automatic ones.
  const off = readRows_(TABS.AUTO).concat(readRows_(TABS.DAYS_OFF)), over = readRows_(TABS.OVERRIDES);
  const out = JSON.stringify({
    source: state.source, sourceUpdated: state.sourceUpdated, checkedAt: state.checkedAt, error: state.error,
    days: [today, nextSchoolDay(today)].map(d => Object.assign({ date: d },
      applyOverrides(applyDaysOff(noteHeld_(dayView(state.alerts || [], d)), off, index, d), over, index, d)))
  });
  try { cache.put('status', out, 120); } catch (e) { /* too large to cache: fine */ }
  return out;
}

function noteHeld_(view) {
  Object.keys(view.districts).forEach(id => {
    const d = view.districts[id];
    if (d.held) d.text += '. Posted earlier today and no longer on the list.';
    delete d.held;
  });
  return view;
}

/* ---------- Setup and refresh ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Closings Map')
    .addItem('1. Set up (run once)', 'setup')
    .addItem('Refresh closings now', 'refreshClosings')
    .addItem('Test the closings feed', 'testFeed')
    .addItem('Update school calendars now', 'updateCalendarsNow')
    .addItem('Reload district boundaries', 'loadBoundaries')
    .addToUi();
}

function setup() {
  tab_(TABS.DISTRICTS, ['District ID', 'Short name', 'Official name', 'Website']);
  loadBoundaries();
  tab_(TABS.OVERRIDES, ['District', 'Status', 'Note', 'Date (applies this day only)']);
  const al = tab_(TABS.ALIASES, ['Name the station uses', 'District it means']);
  if (al.getLastRow() < 2) al.getRange(2, 1, DEFAULT_ALIASES.length, 2).setValues(DEFAULT_ALIASES);
  const off = tab_(TABS.DAYS_OFF, ['District', 'First day off', 'Last day off', 'Reason', 'Source', 'Check']);
  if (off.getLastRow() < 2) {
    const seed = [['All districts', '2026-12-25', '2026-12-25', 'Christmas Day', 'Holiday', ''],
      ['All districts', '2027-01-01', '2027-01-01', "New Year's Day", 'Holiday', '']];
    Object.keys(WINTER_BREAK).forEach(k => WINTER_BREAK[k].split(',').forEach(n =>
      seed.push([n].concat(k.split('|'), ['Winter break', CONFIRMED[n] || 'minnesotaschoolcalendar.com', '']))));
    off.getRange(2, 1, seed.length, 6).setValues(seed);
  }
  const sources = readRows_(TABS.DAYS_OFF).map(r => r[0] + '|' + r[4]);
  append_(TABS.DAYS_OFF, HAND_ROWS.filter(r => sources.indexOf(r[0] + '|' + r[4]) < 0).map(r => r.concat('')));
  tab_(TABS.RECORD, RECORD_HEADERS).getRange('B:B').setNumberFormat('@');
  tab_(TABS.AUTO, ['District', 'First day off', 'Last day off', 'Reason', 'Source']);
  const cal = tab_(TABS.CALENDARS, ['District', 'Calendar page or .ics link', 'Last checked', 'Result']);
  if (cal.getLastRow() < 2) {
    const index = buildIndex_();
    cal.getRange(2, 1, CAL_PAGES.length, 4).setValues(CAL_PAGES.map(p => {
      const name = CAL_NAMES[p] || p.replace(/-/g, ' ');
      return [index.info[findDistrict(name, index)] || name, CAL_SITE + p + '/', '', ''];
    }));
  }
  tab_(TABS.UNMATCHED, ['Listed name', 'Status text', 'Last seen']);
  tab_(TABS.HISTORY, ['Logged at', 'District ID', 'District', 'Status', 'Status text', 'For date']);
  repairIds_();

  const ov = tab_(TABS.OVERRIDES);
  const rule = SpreadsheetApp.newDataValidation();
  ov.getRange('B2:B500').setDataValidation(rule.requireValueInList(STATUS_LABELS, true).build());
  ov.getRange('A2:A500').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(tab_(TABS.DISTRICTS).getRange('B2:B500'), true).build());

  ScriptApp.getProjectTriggers()
    .filter(t => ['refreshClosings', 'updateCalendars'].indexOf(t.getHandlerFunction()) >= 0)
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('refreshClosings').timeBased().everyMinutes(CONFIG.REFRESH_MINUTES).create();
  ScriptApp.newTrigger('updateCalendars').timeBased().everyHours(1).create();

  refreshClosings();
  updateCalendars();
}

/** Downloads district shapes from the public boundary service. Rerun once a year. */
function loadBoundaries() {
  const q = {
    where: '1=1', outFields: 'SDTYPE,SDNUMBER,PREFNAME,SHORTNAME,WEB_URL', returnGeometry: 'true',
    outSR: '4326', maxAllowableOffset: '0.0008', geometryPrecision: '4', f: 'geojson'
  };
  const url = CONFIG.BOUNDARY_URL + '?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  const geo = slimGeo(JSON.parse(UrlFetchApp.fetch(url).getContentText()));
  if (geo.features.length < 300) throw new Error('Expected about 329 districts, got ' + geo.features.length);
  writeBlob_(TABS.GEO, JSON.stringify(geo));

  const rows = geo.features.map(f => [f.id, f.properties.short, f.properties.name, f.properties.web])
    .sort((a, b) => a[1].localeCompare(b[1]));
  const sh = tab_(TABS.DISTRICTS);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  sh.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
}

/** Runs on the timer. If the feed fails, the last good data stays and the page shows a warning. */
function refreshClosings() {
  const lock = LockService.getScriptLock();
  const t0 = Date.now(), marks = [];
  const mark = what => marks.push(what + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (!lock.tryLock(5000)) { console.log('Skipped: another run was still going.'); return; }
  try {
    mark('start');
    const old = JSON.parse(readBlob_(TABS.STATE) || '{}');
    const now = new Date();
    const index = buildIndex_();
    mark('read sheet');
    let state;
    try {
      const html = UrlFetchApp.fetch(CONFIG.FEED_URL).getContentText();
      mark('download FOX 9');
      const feed = parseFeed(html);
      const today = today_(), hour = Number(Utilities.formatDate(now, CONFIG.TZ, 'H')), before = old.alerts || [];
      const alerts = holdForToday(datedAlerts(feed.entries, index, before, today, hour), before, today, hour, now.getTime());
      state = {
        source: CONFIG.FEED_NAME, sourceUpdated: feed.updated, checkedAt: now.toISOString(),
        error: '', alerts: alerts
      };
      logHistory_(old.alerts || [], alerts, now);
      const extra = list => JSON.stringify((list || []).filter(a => !a.id).map(a => [a.listed, a.text]));
      if (extra(alerts) !== extra(old.alerts)) logUnmatched_(alerts.filter(a => !a.id), now);
      mark('log changes');
    } catch (e) {
      state = Object.assign({ alerts: [] }, old, { error: String(e.message || e) });
    }
    state.recorded = old.recorded || '';
    try {
      state.recorded = recordPastDays_(state.recorded, index);
    } catch (e) { console.log('Daily record will retry: ' + e.message); }
    mark('daily record');
    writeBlob_(TABS.STATE, JSON.stringify(state));
    mark('save');
    checkDaysOff_(index);
    mark('check days off');
    CacheService.getScriptCache().remove('status');
    getStatus(); // have the answer ready for the next visitor
    mark('prepare page');
  } finally {
    lock.releaseLock();
    console.log(marks.join(' | ')); // shown when you expand the run under Executions
  }
}

function testFeed() {
  const ui = SpreadsheetApp.getUi();
  const html = UrlFetchApp.fetch(CONFIG.FEED_URL).getContentText();
  let feed;
  try { feed = parseFeed(html); } catch (e) { feed = { updated: e.message, entries: [] }; }
  if (!feed.entries.length) {
    const at = Math.max(0, html.search(/delayed|closed/i));
    ui.alert(feed.updated + '\n\nNothing listed. Page code (' + html.length + ' characters):\n\n' +
      html.slice(Math.max(0, at - 500), at + 500));
    return;
  }
  refreshClosings();
  const alerts = JSON.parse(readBlob_(TABS.STATE) || '{}').alerts || [];
  const n = alerts.filter(a => a.id).length;
  ui.alert(feed.updated + '\n\n' + feed.entries.length + ' listed, ' + n +
    ' matched to a district.\n\nFirst few:\n' +
    alerts.slice(0, 8).map(a => a.listed + ': ' + a.text + ' [for ' + a.days.join(', ') + ']').join('\n'));
}

/* ---------- Pure logic (no Google services) ---------- */

function slimGeo(geo) {
  return {
    type: 'FeatureCollection',
    features: geo.features.filter(f => f.geometry).map(f => {
      const p = f.properties;
      // Type + number: Aitkin and Minneapolis are both number 1, with different types.
      const id = p.SDTYPE + '-' + p.SDNUMBER;
      return {
        type: 'Feature', id: id, geometry: f.geometry,
        properties: { name: p.PREFNAME, short: p.SHORTNAME || p.PREFNAME, web: p.WEB_URL || '' }
      };
    })
  };
}

function cleanText(html) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '; ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&#0?39;|&rsquo;|&apos;|&#8217;/gi, "'")
    .replace(/&quot;/gi, '"').replace(/&ndash;|&#8211;/gi, '-').replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ').replace(/(\s*;\s*)+/g, '; ').replace(/^[;\s]+|[;\s]+$/g, '');
}

const STATUS_START = /^(closed|closing (early|at|\d)|delayed|delay\b|\d+(\.\d+)?[\s-]*(hours?|hrs?|minutes?|mins?)[\s-]*(late|delay)|(two|one)[\s-]hours? (late|delay)|late start|opening (late|at)|early (dismiss|releas|clos)|dismiss|e-?\s?learning|distance learning|virtual|remote learning|no (school|classes)|cancel|(evening|after.?school|all) .*cancel|activities)/i;

/** Reads the station's list by its own labels. The other two readers are backups in case the page changes. */
function parseFeed(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const plain = cleanText(html);
  const stamp = plain.match(/updated\s+[a-z]+,?\s+[a-z]+\.?\s+\d{1,2}(?:,?\s+\d{4})?\s+at\s+\d{1,2}:\d{2}\s*[ap]\.?m\.?/i);
  let entries = readLabels(html);
  if (!entries.length) entries = readTable(html);
  if (!entries.length) entries = readByOrder(html);
  // Never report a page we could not read as "all clear".
  if (!entries.length && (!stamp || /\b(delayed|closed|hours? late)\b/i.test(plain))) {
    throw new Error('The closings page loaded, but its list could not be read. Its layout may have changed.');
  }
  return { updated: stamp ? stamp[0] : '', entries: entries };
}

// FOX 9 marks each school with CLASS="orgname" and its notice with CLASS="status".
function readLabels(html) {
  const out = [];
  html.split(/<[^>]*\bclass\s*=\s*["']?orgname\b[^>]*>/i).slice(1).forEach(part => {
    const halves = part.split(/<[^>]*\bclass\s*=\s*["']?status\b[^>]*>/i);
    const first = t => cleanText(t.split(/<\/font>|<\/td>/i)[0]);
    const name = first(halves[0]);
    if (name) out.push({ name: name, text: halves.length > 1 ? first(halves[1]) : '' });
  });
  return out;
}

// Closing </td> and </tr> tags are optional in HTML, so only the opening tags are relied on.
function readTable(html) {
  const out = [];
  html.split(/<tr\b[^>]*>/i).slice(1).forEach(chunk => {
    const row = chunk.split(/<\/tr>|<\/table>/i)[0];
    const cells = row.split(/<t[dh]\b[^>]*>/i).slice(1).map(cleanText).filter(String);
    const text = cells.slice(1).join('; ');
    if (text && STATUS_START.test(text)) out.push({ name: cells[0], text: text });
  });
  return out;
}

// Works for any markup: a name is whatever text comes just before a status such as "Delayed 2 hours".
function readByOrder(html) {
  const bits = html.replace(/<(script|style|select|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(b|i|em|strong|span|font|a)\b[^>]*>/gi, m => /^<\/?(b|i|em)\b/i.test(m) ? '' : '\u0001')
    .split(/<[^>]*>|\u0001/).map(cleanText).filter(t => t && !/^return to top$/i.test(t));
  const starts = [];
  bits.forEach((t, i) => {
    if (i > 0 && STATUS_START.test(t) && !STATUS_START.test(bits[i - 1])) starts.push(i);
  });
  return starts.map((at, n) => ({
    name: bits[at - 1].replace(/[:\s-]+$/, ''),
    text: bits.slice(at, n + 1 < starts.length ? starts[n + 1] - 1 : bits.length).join('; ')
  }));
}

function classify(text) {
  // "This is not a flex learning day" is not a flex learning day.
  const t = text.toLowerCase().replace(/\b(not|isn't|no) (an? )?(e-?\s?learning|flex(ible)?( learning)?|distance learning|virtual|online|remote( learning)?)( day)?/g, ' ');
  const first = t.split(';')[0];
  const remote = /e-?\s?learning|distance learning|virtual|online|remote learning|flex(ible)? learning/;
  if (remote.test(t)) return 'elearning';
  const one = s => {
    if (/activit|after.?school|athletic|practice|evening/.test(s) && /cancel|clos|postpone|\bno\b/.test(s)) return 'activities';
    if (/delay|late start|hours? late|starting (late|at)|opening (late|at)/.test(s)) return 'late';
    if (/early|dismiss|releas|clos\w* at \d/.test(s)) return 'early';
    if (/clos|cancel|no school|no classes|snow day/.test(s)) return 'closed';
    return '';
  };
  return one(first) || one(t) || 'other';
}

/** "Park Rapids Area Schools" and "Park Rapids Public School District" both become "park rapids". */
function normName(s) {
  return String(s).toLowerCase()
    .replace(/\s-\s*[a-z. ]+\bco(unty|\.)?\s*$/, ' ') // "St. Peter District - Nicollet Co."
    .replace(/\([^)]*\)/g, ' ').replace(/\b([a-z])\.(?=[a-z]\b)/g, '$1').replace(/&/g, ' ')
    .replace(/['.]/g, '').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bsaint\b/g, 'st').replace(/\bhts\b/g, 'heights').replace(/\bmount\b/g, 'mt')
    .replace(/\b(isd|ssd|csd|no|dist|district|independent)\s+\d{1,4}\b/g, ' ')
    .replace(/\b(public|schools?|districts?|dist|isd|independent|area|community|and|the|mn|minnesota)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** districts: [[id, short, official], ...]; aliases: [[listed name, district name], ...] */
function makeIndex(districts, aliases) {
  const byName = {}, info = {}, clash = {};
  districts.forEach(d => {
    info[d[0]] = d[1];
    [d[1], d[2]].forEach(n => {
      const k = normName(n);
      if (byName[k] && byName[k] !== d[0]) clash[k] = true;
      byName[k] = d[0];
    });
  });
  Object.keys(clash).forEach(k => delete byName[k]);
  (aliases || []).forEach(a => {
    const id = byName[normName(a[1])];
    if (a[0] && id) byName[normName(a[0])] = id;
  });
  return { byName: byName, info: info };
}

/** Exact match after cleanup, or an explicit district number. It never guesses. */
function findDistrict(name, index) {
  const id = index.byName[normName(name)];
  if (id) return id;
  if (/charter|academy|catholic|lutheran|christian|montessori/i.test(name)) return null;
  const m = String(name).match(/\b(?:isd|district|dist\.?)\s*(?:no\.?\s*)?#?\s*(\d{1,4})\b/i);
  const key = m && '01-' + ('000' + m[1]).slice(-4);
  return key && index.info[key] ? key : null;
}

/* Dates are 'yyyy-mm-dd' strings throughout; noon UTC avoids daylight-saving surprises. */
function addDays(day, n) {
  return new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
}
function weekday(day) { return new Date(day + 'T12:00:00Z').getUTCDay(); }
function nextSchoolDay(day) {
  let d = addDays(day, 1);
  while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
  return d;
}

/** Finds the days a notice names: "Wednesday, December 23", "12/23", "Closed Wednesday", "tomorrow". */
function datesIn(text, today) {
  // "Reopening Thursday" names a day that is NOT closed.
  const t = text.toLowerCase().split(/;/).filter(p => !/re-?open|resum|back (in|to)\b/.test(p)).join('; ');
  const out = [], year = Number(today.slice(0, 4));
  const push = (m, d) => {
    let best = '';
    [year - 1, year, year + 1].forEach(y => {
      const k = y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
      if (isNaN(Date.parse(k))) return;
      if (!best || Math.abs(Date.parse(k) - Date.parse(today)) < Math.abs(Date.parse(best) - Date.parse(today))) best = k;
    });
    if (best) out.push(best);
  };
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let rest = t.replace(/(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day,?\s+)?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d|:)(?:st|nd|rd|th)?(?:\s*-\s*(\d{1,2})(?!\d|:))?/g,
    (x, m, d, e) => { push(months.indexOf(m) + 1, Number(d)); if (e) push(months.indexOf(m) + 1, Number(e)); return ' '; });
  rest = rest.replace(/\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])\b(?:\/\d{2,4})?/g, (x, m, d) => { push(Number(m), Number(d)); return ' '; });
  if (/\btoday\b/.test(rest)) out.push(today);
  if (/\btomorrow\b/.test(rest)) out.push(addDays(today, 1));
  ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].forEach((w, i) => {
    if (new RegExp('\\b' + w + '\\b').test(rest)) out.push(addDays(today, (i - weekday(today) + 7) % 7));
  });
  let days = out.filter((d, i) => out.indexOf(d) === i).sort();
  if (days.length === 2 && /\b(through|thru|until|to)\b|\d\s*-\s*(\d|[a-z]{3})/.test(t)) {
    const all = [];
    for (let d = days[0]; d <= days[1] && all.length < 31; d = addDays(d, 1)) all.push(d);
    days = all;
  }
  return days;
}

/**
 * Attaches a district and the day(s) each notice is for.
 * With no date given: in the morning it means today. If it first appears after noon, it's too late to
 * call off today, so a closing or late start means the next school day.
 */
function datedAlerts(entries, index, before, today, hour) {
  return entries.map(e => {
    const id = findDistrict(e.name, index), status = classify(e.text);
    let days = datesIn(e.text, today), assumed = false;
    if (!days.length) {
      // Already up for today, perhaps reworded since? Then it still means today.
      const wasToday = before.some(b => b.listed === e.name && b.status === status && !b.held && b.days.indexOf(today) >= 0);
      const sameDayOnly = status === 'early' || status === 'activities';
      const later = hour >= 12 && !wasToday && !sameDayOnly;
      days = [later ? nextSchoolDay(today) : today];
      assumed = later;
    }
    // Sometimes a school is listed with only a date. Say so rather than guess that it's closed.
    const bare = status === 'other' && !/[a-z]/i.test(e.text.replace(/\b(on|the|and|sun|mon|tues?|wed(nes)?|thur?s?|fri|sat(ur)?)(day)?\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d+(st|nd|rd|th)\b/gi, ''));
    const shown = bare ? 'Listed with no closing or delay given' + (e.text ? ': ' + e.text : '') : e.text;
    return { id: id || '', name: id ? index.info[id] : '', listed: e.name, status: status, text: shown, days: days, assumed: assumed };
  });
}

/**
 * The station starts clearing its list while the closing is still in effect. From 5 AM on, a notice for
 * today stays on the map until midnight, marked as no longer listed. One that was up for under
 * 30 minutes was probably a mistake, so it goes.
 */
function holdForToday(alerts, before, today, hour, nowMs) {
  const since = {};
  before.forEach(b => { if (b.since) since[b.listed + '|' + b.days.join()] = b.since; });
  alerts.forEach(a => { a.since = since[a.listed + '|' + a.days.join()] || nowMs; });
  if (hour < 5) return alerts;
  const covered = {};
  // "Evening activities canceled" adds to a morning closing. It doesn't replace it.
  const minor = x => x.status === 'activities' || x.status === 'other';
  alerts.forEach(a => {
    if (a.id && a.days.indexOf(today) >= 0) covered[a.id] = covered[a.id] === 'main' || !minor(a) ? 'main' : 'minor';
  });
  const kept = before.filter(b => b.id && covered[b.id] !== 'main' && !(covered[b.id] && minor(b)) && b.days.indexOf(today) >= 0 &&
    (b.held || !b.since || nowMs - b.since >= 30 * 60000));
  return alerts.concat(kept.map(b => Object.assign({}, b, { days: [today], held: true })));
}

/** The alerts that apply on one day, in the shape the page draws. */
function dayView(alerts, day) {
  const districts = {}, unmatched = [];
  const rank = ['closed', 'elearning', 'late', 'early', 'activities', 'other'];
  alerts.filter(a => a.days.indexOf(day) >= 0).forEach(a => {
    if (!a.id) { unmatched.push({ name: a.listed, text: a.text }); return; }
    const had = districts[a.id];
    if (!had || rank.indexOf(a.status) < rank.indexOf(had.status)) {
      districts[a.id] = { name: a.name, status: a.status, text: a.text, assumed: a.assumed, held: a.held };
    }
  });
  return { districts: districts, unmatched: unmatched };
}

/* ---------- School calendars ---------- */

function updateCalendarsNow() {
  const left = updateCalendars();
  SpreadsheetApp.getUi().alert(left
    ? left + ' calendars still to read. The hourly timer will finish them, or run this again.'
    : 'All calendars are up to date.');
}

/** Reads the calendars that are due, a few at a time, pausing between requests to go easy on the site. */
function updateCalendars() {
  const lock = LockService.getScriptLock(), started = Date.now(), now = new Date();
  const rows = readRows_(TABS.CALENDARS), index = buildIndex_(), sh = tab_(TABS.CALENDARS);
  const due = rows.map((r, i) => i).filter(i => {
    if (!rows[i][0] || !rows[i][1]) return false;
    if (!(rows[i][2] instanceof Date)) return true;
    const age = (now - rows[i][2]) / 864e5;
    return age > (/^OK/.test(rows[i][3]) ? CAL_RECHECK_DAYS : 1);
  });
  const got = {};
  let done = 0;
  for (; done < due.length && Date.now() - started < 200000; done++) {
    const i = due[done], row = rows[i], id = findDistrict(row[0], index);
    let result;
    try {
      if (!id) throw new Error('District not found');
      const found = fetchCalendar_(row[1], schoolYear(today_()));
      const off = calendarDaysOff(found.text);
      if (!off.length) throw new Error('No days off found in this calendar');
      got[id] = off.map(o => [index.info[id], o.from, o.to, safe_(o.reason), found.url]);
      result = 'OK: ' + off.length + ' entries';
    } catch (e) { result = String(e.message || e).slice(0, 200); }
    sh.getRange(i + 2, 3, 1, 2).setValues([[now, result]]);
    Utilities.sleep(1000);
  }
  const names = Object.keys(got).map(id => index.info[id]);
  if (names.length) {
    lock.waitLock(20000);
    try {
      const auto = tab_(TABS.AUTO), old = readRows_(TABS.AUTO);
      const keep = old.map(r => r.slice(0, 5)).filter(r => r[0] && names.indexOf(r[0]) < 0);
      const all = keep.concat(...Object.keys(got).map(id => got[id]));
      auto.getRange(2, 1, all.length, 5).setValues(all);
      if (old.length > all.length) auto.getRange(all.length + 2, 1, old.length - all.length, 5).clearContent();
      CacheService.getScriptCache().remove('status');
    } finally { lock.releaseLock(); }
  }
  return due.length - done;
}

function schoolYear(day) {
  const y = Number(day.slice(0, 4)), start = Number(day.slice(5, 7)) >= 7 ? y : y - 1;
  return start + '-' + (start + 1);
}

/** Accepts a direct .ics link or a page that links to one. */
function fetchCalendar_(link, year) {
  const get = u => {
    const r = UrlFetchApp.fetch(u, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Page not available (' + r.getResponseCode() + ')');
    return r.getContentText();
  };
  let url = String(link).trim().replace(/^webcal:/i, 'https:');
  if (url.indexOf(CAL_SITE) === 0 && !/\d{4}-\d{4}|\.ics/.test(url)) url = url.replace(/\/?$/, '/') + year + '/';
  let text = get(url);
  if (!/BEGIN:VCALENDAR/.test(text)) {
    const ics = findIcs(text, url);
    if (!ics) throw new Error('No calendar file on this page');
    url = ics;
    text = get(url);
    if (!/BEGIN:VCALENDAR/.test(text)) throw new Error('The calendar file could not be read');
  }
  return { url: url, text: text };
}

function findIcs(html, base) {
  const links = (html.match(/(?:https?|webcal):\/\/[^"'<>\s?=]+\.ics|href=["'][^"'?]+\.ics/gi) || [])
    .map(u => u.replace(/^href=["']/i, '').replace(/^webcal:/i, 'https:'));
  if (!links.length) return '';
  const u = links[0];
  if (/^https?:/i.test(u)) return u;
  if (/^\/\//.test(u)) return 'https:' + u;
  return u.charAt(0) === '/' ? base.match(/^https?:\/\/[^/]+/i)[0] + u : base.replace(/[^/]*$/, '') + u;
}

/** Whole-district days off in an .ics file -> [{ from, to, reason }] */
function calendarDaysOff(ics) {
  const clean = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  const named = /\b(winter|christmas|holiday|spring|fall|thanksgiving|mea)\b.*\b(break|vacation|recess|holiday)\b|\b(labor|memorial|presidents'?|new year'?s|christmas|thanksgiving) day\b|martin luther king|good friday/i;
  const partial = /\bonly\b|elementary|secondary|middle|high school|kindergarten|preschool|\bgr(ades?)?\b\.?|\bk-?\d|early (release|out|dismissal)|late start/i;
  const out = [], seen = {};
  ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1).forEach(ev => {
    const field = n => { const m = ev.match(new RegExp('^' + n + '(?:;[^:\\r\\n]*)?:(.*)$', 'm')); return m ? clean(m[1]) : ''; };
    const name = field('SUMMARY'), about = field('DESCRIPTION'), iso = v => v.replace(/^(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3');
    if (/does not establish a whole-district/i.test(about) || partial.test(name)) return;
    if (!/no school|no classes/i.test(name + ' ' + about) && !named.test(name)) return;
    const a = field('DTSTART'), b = field('DTEND');
    if (!/^\d{8}/.test(a)) return;
    const from = iso(a);
    let to = /^\d{8}/.test(b) ? iso(b) : from;
    if (/^\d{8}$/.test(b) && to > from) to = addDays(to, -1); // an all-day end date is the day after
    const reason = name.replace(/^Student Holiday$/i, 'No school'), key = from + to;
    if (seen[key]) return;
    seen[key] = true;
    out.push({ from: from, to: to, reason: reason });
  });
  return out.sort((x, y) => x.from < y.from ? -1 : 1);
}

/** One Days off row -> { ids, all, from, to, problem }. A cell may hold several districts, separated by commas. */
function readDayOff(row, index) {
  const out = { ids: [], all: false, from: dayKey_(row[1]), to: dayKey_(row[2]) || dayKey_(row[1]), problem: '' };
  const bad = [];
  String(row[0] || '').split(/[,;\n]/).map(n => n.trim()).filter(String).forEach(n => {
    if (/^all( districts)?$/i.test(n)) { out.all = true; return; }
    const id = findDistrict(n, index);
    if (id) out.ids.push(id); else bad.push(n);
  });
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (bad.length) out.problem = 'District not found: ' + bad.join(', ');
  else if (!iso.test(out.from) || !iso.test(out.to)) out.problem = 'Check the dates';
  else if (out.to < out.from) out.problem = 'Last day is before first day';
  return out;
}

/** A planned day off outranks a station alert, because students were not coming anyway. */
function applyDaysOff(state, rows, index, today) {
  const out = Object.assign({}, state, { districts: Object.assign({}, state.districts) });
  const add = (id, r, d) => {
    const alert = (state.districts || {})[id], reason = String(r[3] || 'No school');
    const p = d.to.split('-').map(Number);
    out.districts[id] = { name: index.info[id], status: 'planned',
      text: reason + (d.to > d.from ? ', through ' + p[1] + '/' + p[2] : '') };
    if (alert) out.districts[id].alert = alert.text;
  };
  const live = rows.map(r => [r, readDayOff(r, index)])
    .filter(x => /^\d{4}-/.test(x[1].from) && x[1].from <= today && today <= x[1].to);
  live.filter(x => x[1].all).forEach(x => Object.keys(index.info).forEach(id => add(id, x[0], x[1])));
  live.forEach(x => x[1].ids.forEach(id => add(id, x[0], x[1]))); // a district's own row wins over "All districts"
  return out;
}

function applyOverrides(state, rows, index, today) {
  const keys = { 'closed': 'closed', 'e-learning': 'elearning', 'late start': 'late', 'early dismissal': 'early',
    'activities': 'activities', 'other': 'other', 'open': 'open' };
  const out = Object.assign({}, state, { districts: Object.assign({}, state.districts) });
  rows.forEach(r => {
    const id = r[0] && findDistrict(r[0], index);
    const st = keys[String(r[1]).toLowerCase()];
    if (!id || !st || dayKey_(r[3]) !== today) return;
    if (st === 'open') { delete out.districts[id]; return; }
    out.districts[id] = { name: index.info[id], listed: r[0], status: st, text: String(r[2] || r[1]), manual: true };
  });
  return out;
}

/* ---------- Sheet helpers ---------- */

// Each call to a Google service costs about a millisecond, so ask once per distinct date, not once per cell.
const DAY_KEYS = {};
let sheetZone = '';
function dayKey_(v) {
  // Date cells are midnight in the Sheet's own time zone, so read them back in that zone.
  if (v instanceof Date) {
    sheetZone = sheetZone || SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    const ms = v.getTime();
    return DAY_KEYS[ms] || (DAY_KEYS[ms] = Utilities.formatDate(v, sheetZone, 'yyyy-MM-dd'));
  }
  const t = String(v || '').trim(), m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2) : t;
}
function today_() { return Utilities.formatDate(new Date(), CONFIG.TZ, 'yyyy-MM-dd'); }

function tab_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (name.charAt(0) === '_') sh.hideSheet();
  }
  if (headers) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readRows_(name) {
  const sh = tab_(name), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, sh.getLastColumn()).getValues();
}

// The Aliases tab comes last, so it wins over the built-in list.
function buildIndex_() { return makeIndex(readRows_(TABS.DISTRICTS), DEFAULT_ALIASES.concat(readRows_(TABS.ALIASES))); }

// Long text is split over cells (limit 50,000 characters each); "~" keeps Sheets from reading it as a formula.
function writeBlob_(name, text) {
  const rows = [];
  for (let i = 0; i < text.length; i += 45000) rows.push(['~' + text.substr(i, 45000)]);
  const sh = tab_(name), had = sh.getLastRow();
  sh.getRange(1, 1, rows.length, 1).setValues(rows);
  if (had > rows.length) sh.getRange(rows.length + 1, 1, had - rows.length, 1).clearContent();
}
function readBlob_(name) {
  const sh = tab_(name), n = sh.getLastRow();
  return n ? sh.getRange(1, 1, n, 1).getValues().map(r => String(r[0]).slice(1)).join('') : '';
}

// Plain text from the web must not run as a formula in the Sheet.
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

function append_(name, rows) {
  if (!rows.length) return;
  const sh = tab_(name);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/** Logs every change in a district's status for today or later, including notices that are taken down. */
function logHistory_(before, after, now) {
  const today = today_(), days = {}, rows = [];
  before.concat(after).forEach(a => a.days.forEach(d => { if (d >= today) days[d] = true; }));
  Object.keys(days).sort().forEach(d => {
    const was = dayView(before, d).districts, is = dayView(after, d).districts;
    Object.keys(is).forEach(id => {
      if (!was[id] || was[id].status !== is[id].status || was[id].text !== is[id].text) {
        rows.push([now, id, is[id].name, is[id].status, safe_(is[id].text), d]);
      }
    });
    Object.keys(was).forEach(id => {
      if (!is[id]) rows.push([now, id, was[id].name, 'removed', 'No longer listed', d]);
    });
  });
  append_(TABS.HISTORY, rows);
}

/** Sheets reads an ID like 01-0011 as a date. Keep the column as text and put back any it changed. */
function repairIds_() {
  const sh = tab_(TABS.HISTORY), rows = readRows_(TABS.HISTORY), index = buildIndex_();
  sh.getRange('B:B').setNumberFormat('@');
  if (rows.length) sh.getRange(2, 2, rows.length, 1).setValues(rows.map(r => [findDistrict(r[2], index) || String(r[1])]));
}

/* ---------- Daily record ---------- */

/**
 * Just after midnight, saves one row per affected district for each finished day.
 * It works from History, not the live list, because the station clears its list during the day.
 * Returns the last day recorded. Missed days are caught up, two weeks at most.
 */
function recordPastDays_(last, index) {
  const yesterday = addDays(today_(), -1);
  if (last >= yesterday) return last;
  const log = readRows_(TABS.HISTORY).filter(r => r[0] instanceof Date).map(r => ({
    at: stamp_(r[0]), ms: r[0].getTime(), id: findDistrict(r[2], index), status: String(r[3]), text: String(r[4]),
    day: dayKey_(r[5]) || dayKey_(r[0]) // the earliest rows had no "For date"
  })).filter(h => h.id);
  const oldest = addDays(yesterday, -13);
  let day = last ? addDays(last, 1) : log.reduce((m, h) => h.day < m ? h.day : m, yesterday);
  if (day < oldest) day = oldest;
  const done = {};
  readRows_(TABS.RECORD).forEach(r => { done[dayKey_(r[0])] = true; });
  const off = readRows_(TABS.AUTO).concat(readRows_(TABS.DAYS_OFF)), over = readRows_(TABS.OVERRIDES);
  let rows = [];
  for (; day <= yesterday; day = addDays(day, 1)) {
    if (!done[day]) rows = rows.concat(dayRecord(day, log, off, over, index));
  }
  append_(TABS.RECORD, rows);
  return yesterday;
}

/** One finished day -> rows for the Daily record tab. */
function dayRecord(day, log, off, over, index) {
  const label = { closed: 'Closed', elearning: 'E-learning', late: 'Late start', early: 'Early dismissal',
    activities: 'Activities', other: 'Other', planned: 'Planned day off' };
  const main = ['closed', 'elearning', 'late', 'early'];
  const seen = {}, districts = {};
  log.filter(h => h.day === day).forEach(h => { (seen[h.id] = seen[h.id] || []).push(h); });
  Object.keys(seen).forEach(id => {
    let steps = seen[id];
    // Taken down before 5 AM, or within 30 minutes, means it was withdrawn. Otherwise the station is just tidying up.
    let up = 0;
    steps.forEach((h, i) => {
      if (h.status !== 'removed') { up = up || h.ms; return; }
      if (h.at < day + ' 05:00' || h.ms - up < 30 * 60000) steps = seen[id].slice(i + 1);
      up = 0;
    });
    steps = steps.filter(h => h.status !== 'removed');
    if (!steps.length) return;
    // An evening "activities canceled" must not replace that morning's closing or late start.
    const big = steps.filter(h => main.indexOf(h.status) >= 0), end = (big.length ? big : steps).slice(-1)[0];
    const path = steps.map(h => label[h.status] || h.status).filter((x, i, a) => x !== a[i - 1]);
    districts[id] = { name: index.info[id], status: end.status, text: end.text, path: path.length > 1 ? path.join(' > ') : '' };
  });
  const paths = {};
  Object.keys(districts).forEach(id => { paths[id] = districts[id].path; });
  const view = applyOverrides(applyDaysOff({ districts: districts }, off, index, day), over, index, day).districts;
  const weekend = weekday(day) === 0 || weekday(day) === 6;
  return Object.keys(view).filter(id => !(weekend && view[id].status === 'planned'))
    .sort((a, b) => view[a].name.localeCompare(view[b].name))
    .map(id => {
      const d = view[id];
      return [day, id, d.name, label[d.status], safe_(d.text),
        d.manual ? 'Override' : d.status === 'planned' ? 'School calendar' : CONFIG.FEED_NAME, paths[id] || '', safe_(d.alert || '')];
    });
}

function stamp_(date) { return Utilities.formatDate(date, CONFIG.TZ, 'yyyy-MM-dd HH:mm'); }

function checkDaysOff_(index) {
  const rows = readRows_(TABS.DAYS_OFF);
  if (!rows.length) return;
  const want = rows.map(r => [r.slice(0, 3).some(String) ? readDayOff(r, index).problem || 'OK' : '']);
  if (want.every((w, i) => w[0] === rows[i][5])) return;
  tab_(TABS.DAYS_OFF).getRange(2, 6, rows.length, 1).setValues(want);
}

function logUnmatched_(list, now) {
  const sh = tab_(TABS.UNMATCHED), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, 3).clearContent();
  append_(TABS.UNMATCHED, list.map(u => [safe_(u.listed), safe_(u.text), now]));
}
