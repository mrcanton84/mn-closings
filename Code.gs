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
  // Second source. Change to true only after WCCO gives permission (its terms require it), then save.
  WCCO_ALLOWED: true,
  WCCO_NAME: 'WCCO',
  WCCO_URL: 'https://assets1.cbsnewsstatic.com/Integrations/SchoolClosings/PRODUCTION/CBS/wcco/WCCOclosings-CBS.xml',
  BOUNDARY_URL: 'https://arcgis.metc.state.mn.us/arcgis/rest/services/LPH/Administrative_GDRS/FeatureServer/1/query',
  REFRESH_MINUTES: 5 // must be 1, 5, 10, 15 or 30
};

const TABS = {
  OVERRIDES: 'Overrides', DAYS_OFF: 'Days off', CALENDARS: 'Calendars', AUTO: 'Auto days off', ALIASES: 'Aliases', UNMATCHED: 'Unmatched',
  HISTORY: 'History', DISTRICTS: 'Districts', RECORD: 'Daily record', PASTE: 'Paste list', REPORTS: 'Other reports', GEO: '_Boundaries', STATE: '_State'
};

const RECORD_HEADERS = ['Date', 'District ID', 'District', 'Status', 'Details', 'Source', 'How it changed', 'Also listed'];

const PASTE_START = 7; // the list is pasted from this row down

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
  ['GHEC', 'Granada Huntley East Chain'], ['GHEC Granada', 'Granada Huntley East Chain'],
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
  if (want === 'day') {
    return ContentService.createTextOutput(getPastDay(e.parameter.day)).setMimeType(ContentService.MimeType.JSON);
  }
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
  const alerts = (state.alerts || []).concat(readReports(readRows_(TABS.REPORTS), index));
  const out = JSON.stringify({
    source: state.source, sourceUpdated: state.sourceUpdated, checkedAt: state.checkedAt, error: state.error,
    days: [today, nextSchoolDay(today)].map(d => Object.assign({ date: d },
      applyOverrides(applyDaysOff(noteHeld_(dayView(alerts, d)), off, index, d), over, index, d)))
  });
  try { cache.put('status', out, 120); } catch (e) { /* too large to cache: fine */ }
  return out;
}

/** A finished day, rebuilt from the Daily record tab in the same shape the live page uses. */
function getPastDay(day) {
  day = String(day || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return JSON.stringify({ missing: true });
  const today = today_();
  if (day >= today) return JSON.stringify(day === today ? { live: true } : { missing: true });
  const cache = CacheService.getScriptCache(), hit = cache.get('day ' + day);
  if (hit) return hit;

  const keys = { 'planned day off': 'planned' }, districts = {};
  let first = '', last = '';
  readRows_(TABS.RECORD).forEach(r => {
    const d = dayKey_(r[0]);
    if (!d) return;
    if (!first || d < first) first = d;
    if (d > last) last = d;
    if (d !== day) return;
    const status = keys[String(r[3]).toLowerCase()] || statusKey(r[3]);
    if (!status) return;
    const o = districts[String(r[1])] = { name: r[2], status: status, text: String(r[4]) };
    if (r[5] === 'Override') o.manual = true; else if (status !== 'planned') o.source = String(r[5]);
    if (r[6]) o.path = String(r[6]);
    if (r[7]) o.alert = String(r[7]);
  });
  const recorded = JSON.parse(readBlob_(TABS.STATE) || '{}').recorded || last;
  // A quiet day inside the recorded range really had nothing. Outside it, nobody was keeping track.
  const out = JSON.stringify(first && day >= first && day <= recorded
    ? { past: true, source: CONFIG.FEED_NAME, days: [{ date: day, districts: districts, unmatched: [] }] }
    : { missing: true, first: first });
  try { cache.put('day ' + day, out, 600); } catch (e) { /* too large to cache: fine */ }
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
    .addItem('Add the pasted list', 'addPastedList')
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
  tab_(TABS.REPORTS, ['District', 'Status', 'Details', 'Date', 'Source', 'Added']);
  const paste = tab_(TABS.PASTE);
  if (!paste.getLastRow()) {
    paste.getRange(1, 1, PASTE_START - 1, 2).setValues([
      ['Fill in B2, paste a closings list into A' + PASTE_START + ', then choose Closings Map > Add the pasted list.', ''],
      ['Where is it from?', ''],
      ['Date (blank = work it out)', ''],
      ['If only names are listed, they are:', 'Closed'],
      ['', ''],
      ['PASTE BELOW THIS LINE', '']]);
  }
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
  tab_(TABS.HISTORY, ['Logged at', 'District ID', 'District', 'Status', 'Status text', 'For date', 'Source']);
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
      const mine = src => before.filter(b => (b.source || CONFIG.FEED_NAME) === src);
      let fresh = datedAlerts(feed.entries, index, mine(CONFIG.FEED_NAME), today, hour);
      if (CONFIG.WCCO_ALLOWED) {
        try {
          const xml = UrlFetchApp.fetch(CONFIG.WCCO_URL).getContentText();
          mark('download WCCO');
          fresh = fresh.concat(datedAlerts(parseWcco(xml, stamp_(now)), index, mine(CONFIG.WCCO_NAME), today, hour)
            .map(a => Object.assign(a, { source: CONFIG.WCCO_NAME })));
        } catch (e) {
          // FOX 9 still works, so keep WCCO's last good notices and carry on.
          console.log('WCCO could not be read: ' + e.message);
          fresh = fresh.concat(mine(CONFIG.WCCO_NAME).filter(b => !b.held));
        }
      }
      const alerts = holdForToday(fresh, before, today, hour, now.getTime());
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

/** WCCO's XML: one RECORD per place, with its own state, category and expiration time. now is 'yyyy-MM-dd HH:mm'. */
function parseWcco(xml, now) {
  if (!/<DATA>[\s\S]*<\/DATA>/.test(xml)) throw new Error('not the expected file');
  const out = [];
  xml.split('<RECORD>').slice(1).forEach(rec => {
    const field = n => { const m = rec.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')); return m ? cleanText(m[1]) : ''; };
    const state = field('STATE'), ends = field('EXPIRATION');
    if (!/^school/i.test(field('FORCED_CATEGORY_NAME')) || (state && state !== 'MN') || /wisconsin/i.test(field('FORCED_COUNTY_NAME'))) return;
    if (ends && ends.slice(0, 16) < now) return;
    const name = field('FORCED_ORGANIZATION_NAME') || field('ORGANIZATION_NAME1');
    if (name) out.push({ name: name, text: field('COMPLETE_STATUS') || field('STATUS_NAME1') });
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
    // "All classes, activities, programs cancelled" and "Closed; all activities canceled" are closings.
    if (/\ball (schools|classes)\b.*(clos|cancel)|\b(schools|classes) (are |is )?(closed|cancel)/.test(s)) return 'closed';
    if (/^\s*closed\b(?! (at|for) )/.test(s) && !/\bat \d/.test(s)) return 'closed';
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
    .replace(/\bpublic\s*(&|and)\s*parochial\b/g, ' ') // as WCCO lists STMA
    .replace(/#\s*\d{1,4}\b/g, ' ') // "Wabasha-Kellogg Public #811"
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
  // "Maple Lake #881 & St. Tim's Prchl": the number counts if the name also starts with that district's.
  const num = String(name).match(/#\s*(\d{1,4})\b/), numId = num && '01-' + ('000' + num[1]).slice(-4);
  if (numId && index.info[numId] && (normName(name) + ' ').indexOf(normName(index.info[numId]) + ' ') === 0) return numId;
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
  before.forEach(b => { if (b.since) since[(b.source || '') + b.listed + '|' + b.days.join()] = b.since; });
  alerts.forEach(a => { a.since = since[(a.source || '') + a.listed + '|' + a.days.join()] || nowMs; });
  if (hour < 5) return alerts;
  // Each station is judged on its own list: WCCO's milder notice must not erase a closing FOX 9 posted.
  // "Evening activities canceled" adds to a morning closing. It doesn't replace it.
  const covered = {}, minor = x => x.status === 'activities' || x.status === 'other';
  const key = x => x.id + '|' + (x.source || '');
  alerts.forEach(a => {
    if (a.id && a.days.indexOf(today) >= 0) covered[key(a)] = covered[key(a)] === 'main' || !minor(a) ? 'main' : 'minor';
  });
  const kept = before.filter(b => b.id && covered[key(b)] !== 'main' && !(covered[key(b)] && minor(b)) && b.days.indexOf(today) >= 0 &&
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
      districts[a.id] = { name: a.name, status: a.status, text: a.text, assumed: a.assumed, held: a.held, source: a.source };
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

function statusKey(label) {
  return { 'closed': 'closed', 'e-learning': 'elearning', 'late start': 'late', 'early dismissal': 'early',
    'activities': 'activities', 'other': 'other', 'open': 'open' }[String(label).toLowerCase()];
}

/* ---------- Lists pasted in from other sources ---------- */

/** Other reports rows -> alerts. They add to FOX 9's list; if both have a district, the more serious one shows. */
function readReports(rows, index) {
  return rows.map(r => {
    const id = r[0] && findDistrict(r[0], index), status = statusKey(r[1]);
    return id && status && status !== 'open' &&
      { id: id, name: index.info[id], listed: r[0], status: status, text: String(r[2] || r[1]), days: [dayKey_(r[3])], source: String(r[4] || 'Other report') };
  }).filter(Boolean);
}

/**
 * Reads a list copied from a web page. Each school keeps only its own lines, so a notice can't slide onto its neighbor.
 * Returns { entries: [{ name, text }], skipped: [lines or out-of-state schools] }.
 */
function parsePasted(lines, index, fallback) {
  let raw = lines.map(l => cleanText(String(l)).replace(/^[\u2022*\u00b7-]\s*/, ''));
  // A whole page pasted at once: keep what's between the search box and the footer links.
  const top = raw.findIndex(l => /^search by name$/i.test(l));
  if (top >= 0) raw = raw.slice(top + 1);
  const end = raw.findIndex(l => /^(click here to |follow us on$|featured$|\u00a9)/i.test(l));
  if (end > 0) raw = raw.slice(0, end);
  const all = raw.filter(String), entries = [], skipped = [];
  // WCCO: name, region, blank, type ("School"), blank, notice. The type is the one line every entry has.
  const region = /^(metro|twin cities|greater minnesota|minnesota|wisconsin|iowa|north dakota|south dakota|mn|wi|ia|nd|sd)$/i;
  const type = /^(schools?|colleges?|preschool\/daycare|preschool|daycare|child ?care|business(es)?|civic\/community|church(es)?|government|organizations?|other)$/i;
  const at = [];
  raw.forEach((l, t) => {
    if (t < 1 || !l) return;
    const boxed = t > 1 && !raw[t - 1] && raw[t + 1] === '' && region.test(raw[t - 2]); // a type not seen before
    if (!type.test(l) && !boxed) return;
    let p = t - 1;
    const gap = !raw[p];
    while (p >= 0 && !raw[p]) p--;
    // The region is sometimes missing; then the name sits directly above the type.
    // A gap means the line above is a region, unless the line above that is clearly a notice or this is a known district.
    const has = p > 0 && (region.test(raw[p]) || (gap && !!raw[p - 1] && !/\bclosed\b|cancel|delay/i.test(raw[p - 1]) && !findDistrict(raw[p], index))), name = has ? p - 1 : p;
    if (name >= 0 && raw[name]) at.push({ type: l, line: t, name: name, region: has ? raw[p] : '' });
  });
  if (at.length > 1 || (at.length && at[0].region)) {
    at.forEach((e, n) => {
      const text = raw.slice(e.line + 1, n + 1 < at.length ? at[n + 1].name : raw.length).filter(String).join('; ');
      if (/^school/i.test(e.type) && !/wisconsin|iowa|dakota|^(wi|ia|nd|sd)$/i.test(e.region)) entries.push({ name: raw[e.name], text: text });
      else skipped.push(raw[e.name]);
    });
    return { entries: entries, skipped: skipped };
  }
  const word = '(?:closed|closing|delayed|late start|early (?:release|dismissal|out)|e-?learning|remote learning|virtual|no school|cancel|buses|\\d+(?:\\.\\d+)?[ -]*(?:hours?|hrs?|minutes?) (?:late|delay)|(?:one|two)[ -]hours? (?:late|delay))';
  const inline = new RegExp('^(.*?[a-z)].*?)\\s*(?:[:|.,\\u2013\\u2014-]\\s*|\\s)(' + word + '\\b.*)$', 'i');
  for (let i = 0; i < all.length; i++) {
    const m = all[i].match(inline), next = all[i + 1] || '';
    if (m && findDistrict(m[1], index)) entries.push({ name: m[1], text: m[2] });
    else if (findDistrict(all[i], index)) {
      // A line under the name that reads like a notice belongs to it, even an unusual one ("Buses are running late").
      const notice = STATUS_START.test(next) || (/\b(bus(es)?|late|delay|open|clos|cancel|remote|learning|activit)/i.test(next) &&
        !/school|college|district|academy|universit|cent(er|re)/i.test(next) && !findDistrict(next, index));
      if (notice) { entries.push({ name: all[i], text: next }); i++; }
      else entries.push({ name: all[i], text: fallback + ' (listed by name only)' });
    } else if (!STATUS_START.test(all[i])) skipped.push(all[i]);
  }
  return { entries: entries, skipped: skipped };
}

/** Menu: reads the Paste list tab into Other reports. */
function addPastedList() {
  const ui = SpreadsheetApp.getUi(), sh = tab_(TABS.PASTE), last = sh.getLastRow();
  const top = sh.getRange(1, 1, PASTE_START - 1, 2).getValues();
  const source = String(top[1][1]).trim(), date = dayKey_(top[2][1]), fallback = String(top[3][1]).trim() || 'Closed';
  if (last < PASTE_START) { ui.alert('Nothing is pasted yet. Paste the list into cell A' + PASTE_START + '.'); return; }
  if (!source) { ui.alert('Type where the list is from in cell B2, such as WCCO or MPR News.'); return; }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { ui.alert('The date in B3 could not be read. Try 1/13/2027, or leave it blank.'); return; }

  const cells = sh.getRange(PASTE_START, 1, last - PASTE_START + 1, sh.getLastColumn());
  const lines = [];
  // One line per row, so an empty column B isn't mistaken for a blank line.
  cells.getValues().forEach(r => r.map(c => c instanceof Date ? dayKey_(c) : String(c)).filter(c => c.trim()).join(' ')
    .split('\n').forEach(l => lines.push(l)));
  const index = buildIndex_(), now = new Date(), today = today_();
  const got = parsePasted(lines, index, fallback);
  const found = datedAlerts(got.entries, index, [], today, Number(Utilities.formatDate(now, CONFIG.TZ, 'H')));
  const label = { closed: 'Closed', elearning: 'E-learning', late: 'Late start', early: 'Early dismissal', activities: 'Activities', other: 'Other' };
  const fresh = {};
  found.filter(a => a.id).forEach(a => (date ? [date] : a.days).filter(d => d >= today || date).forEach(d => {
    fresh[a.name + '|' + d + '|' + source] = [a.name, label[a.status], safe_(a.text), d, source, now];
  }));
  const rows = Object.keys(fresh).map(k => fresh[k]);
  // If a notice still contains another district's name, two entries probably ran together.
  const odd = rows.filter(r => String(r[2]).split('; ').slice(1).some(t => findDistrict(t, index)));
  // Colleges, private schools, businesses and other states are left out on purpose. List only what might be a miss.
  const notOurs = /college|universit|academy|charter|montessori|lutheran|catholic|christian|head start|technical|school of|center|learning/i;
  const unknown = found.filter(a => !a.id).map(a => a.listed);
  const missed = unknown.filter(n => !notOurs.test(n)), left = unknown.length - missed.length + got.skipped.length;
  if (rows.length) {
    // Pasting the same source again replaces its earlier rows for the same district and day.
    const old = readRows_(TABS.REPORTS), key = r => r[0] + '|' + dayKey_(r[3]) + '|' + r[4];
    const all = old.filter(r => r[0] && !fresh[key(r)]).map(r => r.slice(0, 6)).concat(rows), rep = tab_(TABS.REPORTS);
    rep.getRange(2, 1, all.length, 6).setValues(all);
    if (old.length > all.length) rep.getRange(all.length + 2, 1, old.length - all.length, 6).clearContent();
    cells.clearContent();
    CacheService.getScriptCache().remove('status');
  }
  ui.alert(rows.length + ' added from ' + source + ':\n' + rows.map(r => r[0] + ': ' + r[1] + ' (' + r[3] + ')').join('\n') +
    (odd.length ? '\n\nCHECK THESE in Other reports, the details mention another district:\n' + odd.map(r => r[0]).join('\n') : '') +
    (missed.length ? '\n\nNOT MATCHED. If one is a public district, add it to Aliases:\n' + missed.slice(0, 40).join('\n') : '') +
    (left ? '\n\nLeft out ' + left + ' others (colleges, private schools, businesses, other states).' : ''));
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
    if (alert) { out.districts[id].alert = alert.text; out.districts[id].source = alert.source; }
  };
  const live = rows.map(r => [r, readDayOff(r, index)])
    .filter(x => /^\d{4}-/.test(x[1].from) && x[1].from <= today && today <= x[1].to);
  live.filter(x => x[1].all).forEach(x => Object.keys(index.info).forEach(id => add(id, x[0], x[1])));
  live.forEach(x => x[1].ids.forEach(id => add(id, x[0], x[1]))); // a district's own row wins over "All districts"
  return out;
}

function applyOverrides(state, rows, index, today) {
  const out = Object.assign({}, state, { districts: Object.assign({}, state.districts) });
  rows.forEach(r => {
    const id = r[0] && findDistrict(r[0], index);
    const st = statusKey(r[1]);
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
        rows.push([now, id, is[id].name, is[id].status, safe_(is[id].text), d, is[id].source || CONFIG.FEED_NAME]);
      }
    });
    Object.keys(was).forEach(id => {
      if (!is[id]) rows.push([now, id, was[id].name, 'removed', 'No longer listed', d, '']);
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
    at: stamp_(r[0]), ms: r[0].getTime(), id: findDistrict(r[2], index), status: String(r[3]), text: String(r[4]), source: String(r[6] || ''),
    day: dayKey_(r[5]) || dayKey_(r[0]) // the earliest rows had no "For date"
  })).filter(h => h.id);
  const oldest = addDays(yesterday, -13);
  let day = last ? addDays(last, 1) : log.reduce((m, h) => h.day < m ? h.day : m, yesterday);
  if (day < oldest) day = oldest;
  const done = {};
  readRows_(TABS.RECORD).forEach(r => { done[dayKey_(r[0])] = true; });
  const off = readRows_(TABS.AUTO).concat(readRows_(TABS.DAYS_OFF)), over = readRows_(TABS.OVERRIDES);
  const reports = readReports(readRows_(TABS.REPORTS), index);
  let rows = [];
  for (; day <= yesterday; day = addDays(day, 1)) {
    if (!done[day]) rows = rows.concat(dayRecord(day, log, off, over, index, reports));
  }
  append_(TABS.RECORD, rows);
  return yesterday;
}

/** One finished day -> rows for the Daily record tab. */
function dayRecord(day, log, off, over, index, reports) {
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
    districts[id] = { name: index.info[id], status: end.status, text: end.text, source: end.source, path: path.length > 1 ? path.join(' > ') : '' };
  });
  const extra = dayView(reports || [], day).districts, rank = main.concat('activities', 'other');
  Object.keys(extra).forEach(id => {
    const had = districts[id];
    if (!had || rank.indexOf(extra[id].status) < rank.indexOf(had.status)) districts[id] = Object.assign({ path: '' }, extra[id]);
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
        d.manual ? 'Override' : d.status === 'planned' ? 'School calendar' : d.source || CONFIG.FEED_NAME, paths[id] || '', safe_(d.alert || '')];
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
