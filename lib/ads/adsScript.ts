// The script the owner pastes into Google Ads (Tools > Bulk actions > Scripts), in the MANAGER account to cover every account under it, or in a single
// account. It writes campaign cost by month to a Google Sheet, which the app reads every day (lib/ads/sheetSpend.ts). Shown in Settings > Google Ads.
// Written against the Google Ads scripts API (AdsApp.search with GAQL); not yet run in a real account.
export const ADS_SPEND_SCRIPT = `// Writes campaign cost by month to a Google Sheet for the Shopify Theme Auditor (Cost vs Earning).
// 1. Create an empty Google Sheet and share it with the Google account connected in the app (Settings > Service Chat). Paste its address below.
// 2. Run once (Authorize), check the "Spend" tab fills, then set the schedule to Daily.
var SHEET_URL = 'PASTE_THE_SHEET_ADDRESS_HERE';
var MONTHS_BACK = 48; // the first run reads all history; set to 3 afterwards so a run is quick

function main() {
  var rows = [['Month', 'Account', 'Currency', 'Campaign', 'Cost']];
  var to = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  var d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - MONTHS_BACK);
  var from = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
  var query =
    "SELECT campaign.name, segments.month, metrics.cost_micros FROM campaign " +
    "WHERE segments.date BETWEEN '" + from + "' AND '" + to + "' AND metrics.cost_micros > 0";
  if (typeof AdsManagerApp !== 'undefined') {
    var accounts = AdsManagerApp.accounts().get();
    while (accounts.hasNext()) {
      AdsManagerApp.select(accounts.next());
      collect(query, rows);
    }
  } else {
    collect(query, rows);
  }
  write(rows);
  Logger.log('Wrote ' + (rows.length - 1) + ' rows.');
}

function collect(query, rows) {
  var account = AdsApp.currentAccount();
  try {
    var result = AdsApp.search(query);
    while (result.hasNext()) {
      var r = result.next();
      rows.push([String(r.segments.month).substring(0, 7), account.getName(), account.getCurrencyCode(), r.campaign.name, Number(r.metrics.costMicros) / 1000000]);
    }
  } catch (e) {
    Logger.log('Skipped ' + account.getName() + ': ' + e); // a manager account has no campaigns
  }
}

function write(rows) {
  var sheet = SpreadsheetApp.openByUrl(SHEET_URL);
  var tab = sheet.getSheetByName('Spend') || sheet.insertSheet('Spend');
  tab.clear();
  tab.getRange(1, 1, rows.length, 1).setNumberFormat('@'); // keep 2026-11 as text, not a date
  tab.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
}
`;
