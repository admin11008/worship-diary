/**
 * Google Apps Script Web App Bridge for Worship Diary
 * Deploy as:
 *   Execute as: Me (admin11008@gmail.com)
 *   Who has access: Anyone
 *
 * Folders managed inside admin11008@gmail.com Google Drive:
 *   Worship Diary/
 *     ├── <admin11008@gmail.com>/
 *     │     ├── <Entry Google Docs matching Print PDF layout>
 *     │     ├── Uploads/   (Admin uploads & post images)
 *     │     └── Posts/     (One Google Doc per Home Post)
 *     └── <user@gmail.com>/
 *           ├── <User Entry Google Docs matching Print PDF layout>
 *           └── Uploads/   (User Sermon Audio & file uploads)
 */

const ROOT_FOLDER_NAME = 'Worship Diary';
const ADMIN_EMAIL = 'admin11008@gmail.com';
const UPLOADS_FOLDER_NAME = 'Uploads';
const POSTS_FOLDER_NAME = 'Posts';
const MARGIN_03_IN_PT = 21.6; // 0.3 inches * 72 pt/inch

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function safeStr(val) {
  return val == null ? '' : String(val).trim();
}

function normalizeEmail(email) {
  const cleaned = safeStr(email).toLowerCase();
  return cleaned || ADMIN_EMAIL;
}

function getOrCreateSubfolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parent.createFolder(name);
}

function getUserTargetFolders(ownerEmail) {
  const rootIter = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  const rootFolder = rootIter.hasNext()
    ? rootIter.next()
    : DriveApp.createFolder(ROOT_FOLDER_NAME);

  const cleanEmail = normalizeEmail(ownerEmail);
  const userIsAdmin = cleanEmail === ADMIN_EMAIL;
  const userFolder = getOrCreateSubfolder(rootFolder, cleanEmail);
  const uploadsFolder = getOrCreateSubfolder(userFolder, UPLOADS_FOLDER_NAME);
  const postsFolder = userIsAdmin
    ? getOrCreateSubfolder(userFolder, POSTS_FOLDER_NAME)
    : null;

  return {
    rootFolder,
    userFolder,
    uploadsFolder,
    postsFolder,
    ownerEmail: cleanEmail,
    isAdmin: userIsAdmin,
  };
}

function ensureFileInFolder(fileId, targetFolder) {
  const file = DriveApp.getFileById(fileId);
  const targetId = targetFolder.getId();
  const parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === targetId) {
      return;
    }
  }
  file.moveTo(targetFolder);
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function formatReadableDateStr(isoDate) {
  const raw = safeStr(isoDate);
  if (!raw) return 'No Date';
  const parts = raw.split('-');
  if (parts.length !== 3) return raw;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d || m < 1 || m > 12) return raw;
  const dayStr = d < 10 ? '0' + d : String(d);
  return dayStr + ' ' + MONTH_NAMES[m - 1] + ' ' + y;
}

function styleCompactParagraph(para, fontSize, color, bold, fontFamily) {
  para.setSpacingBefore(0);
  para.setSpacingAfter(1);
  para.setLineSpacing(1.15);
  const text = para.editAsText();
  if (fontSize) text.setFontSize(fontSize);
  if (color) text.setForegroundColor(color);
  if (typeof bold === 'boolean') text.setBold(bold);
  if (fontFamily) text.setFontFamily(fontFamily);
  return para;
}

function populateLabeledCell(cell, label, value, options) {
  const opts = options || {};
  cell.setPaddingTop(3);
  cell.setPaddingBottom(4);
  cell.setPaddingLeft(6);
  cell.setPaddingRight(6);
  cell.setBackgroundColor('#ffffff');

  const labelPara = cell.getChild(0).asParagraph();
  labelPara.setText(label);
  styleCompactParagraph(labelPara, 7.2, '#5d554b', true, 'Arial');

  const rawText = value == null ? '' : String(value).replace(/\r\n/g, '\n');
  const lines = rawText.trim() ? rawText.split('\n') : [' '];
  lines.forEach((line, idx) => {
    const valPara = cell.appendParagraph(line || ' ');
    styleCompactParagraph(
      valPara,
      opts.fontSize || 9.2,
      '#1f1b16',
      Boolean(opts.boldValue),
      opts.fontFamily || 'Arial'
    );
    if (opts.lineSpacing) {
      valPara.setLineSpacing(opts.lineSpacing);
    }
    if (idx === lines.length - 1) {
      valPara.setSpacingAfter(0);
    }
  });
}

function appendPrintRowTable(body, columns) {
  const placeholders = [columns.map(() => '')];
  const table = body.appendTable(placeholders);
  table.setBorderColor('#cfc4b2');
  table.setBorderWidth(0.5);

  const row = table.getRow(0);
  columns.forEach((col, idx) => {
    populateLabeledCell(row.getCell(idx), col.label, col.value, col.options);
  });

  return table;
}

function appendTinyGap(body) {
  const gap = body.appendParagraph('');
  gap.setSpacingBefore(0);
  gap.setSpacingAfter(2);
  gap.setLineSpacing(1);
  gap.editAsText().setFontSize(3);
}

function saveEntryAsGoogleDoc(payload) {
  const entry = payload.entry || {};
  const existingDocId = safeStr(payload.existingDocId);
  const ownerEmail = safeStr(payload.ownerEmail) || safeStr(entry.ownerEmail);
  const { userFolder } = getUserTargetFolders(ownerEmail, payload.isAdmin);

  const datePart = safeStr(entry.date) || 'Undated';
  const classPart = safeStr(entry.classification) || 'Worship Service';
  const titlePart = safeStr(entry.sermonTitle) || safeStr(entry.writer) || 'Entry';
  const docTitle = `${datePart} - ${classPart} - ${titlePart}`.slice(0, 120);

  let doc;
  if (existingDocId) {
    try {
      doc = DocumentApp.openById(existingDocId);
      doc.setName(docTitle);
      ensureFileInFolder(doc.getId(), userFolder);
    } catch (e) {
      doc = null;
    }
  }

  if (!doc) {
    doc = DocumentApp.create(docTitle);
    ensureFileInFolder(doc.getId(), userFolder);
  }

  const body = doc.getBody();
  body.clear();
  body.setMarginTop(MARGIN_03_IN_PT);
  body.setMarginBottom(MARGIN_03_IN_PT);
  body.setMarginLeft(MARGIN_03_IN_PT);
  body.setMarginRight(MARGIN_03_IN_PT);

  const readableDate = formatReadableDateStr(entry.date);

  // Header matching DiaryPrintSheet
  const headerTable = body.appendTable([
    ['WORSHIP DIARY', `${classPart}  •  ${readableDate}`],
  ]);
  headerTable.setBorderWidth(0);
  const headerRow = headerTable.getRow(0);

  const leftCell = headerRow.getCell(0);
  leftCell.setPaddingTop(0);
  leftCell.setPaddingBottom(4);
  leftCell.setPaddingLeft(0);
  leftCell.setPaddingRight(4);
  const leftPara = leftCell.getChild(0).asParagraph();
  leftPara.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
  styleCompactParagraph(leftPara, 13, '#1f1b16', true, 'Georgia');

  const rightCell = headerRow.getCell(1);
  rightCell.setPaddingTop(2);
  rightCell.setPaddingBottom(4);
  rightCell.setPaddingLeft(4);
  rightCell.setPaddingRight(0);
  const rightPara = rightCell.getChild(0).asParagraph();
  rightPara.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
  styleCompactParagraph(rightPara, 8.5, '#5d554b', true, 'Arial');

  appendTinyGap(body);

  // Row 1: Writer | Presider | Overseer / Worship Leader
  appendPrintRowTable(body, [
    { label: 'Writer', value: safeStr(entry.writer) },
    { label: 'Presider', value: safeStr(entry.presider) },
    { label: 'Overseer / Worship Leader', value: safeStr(entry.overseer) },
  ]);
  appendTinyGap(body);

  // Row 2: Worship Classification | Date (Date Month Year)
  appendPrintRowTable(body, [
    { label: 'Worship Classification', value: classPart },
    { label: 'Date (Date Month Year)', value: readableDate },
  ]);
  appendTinyGap(body);

  // Row 3: Preparation Song (4 numbered boxes)
  const prepLabel = body.appendParagraph('Preparation Song');
  styleCompactParagraph(prepLabel, 7.2, '#5d554b', true, 'Arial');
  const prepSongs = Array.isArray(entry.preparationSongs) ? entry.preparationSongs : [];
  const prepTable = body.appendTable([
    [0, 1, 2, 3].map((idx) => `${idx + 1}.  ${safeStr(prepSongs[idx])}`),
  ]);
  prepTable.setBorderColor('#cfc4b2');
  prepTable.setBorderWidth(0.5);
  const prepRow = prepTable.getRow(0);
  for (let i = 0; i < 4; i++) {
    const c = prepRow.getCell(i);
    c.setPaddingTop(3);
    c.setPaddingBottom(3);
    c.setPaddingLeft(6);
    c.setPaddingRight(6);
    const p = c.getChild(0).asParagraph();
    styleCompactParagraph(p, 9.2, '#1f1b16', true, 'Arial');
  }
  appendTinyGap(body);

  // Row 4: Standing Song | Prayer
  appendPrintRowTable(body, [
    { label: 'Standing Song', value: safeStr(entry.standingSong) },
    { label: 'Prayer', value: safeStr(entry.standingPrayer) },
  ]);
  appendTinyGap(body);

  // Row 5: Thanks Song | Prayer
  appendPrintRowTable(body, [
    { label: 'Thanks Song', value: safeStr(entry.thanksSong) },
    { label: 'Prayer', value: safeStr(entry.thanksPrayer) },
  ]);
  appendTinyGap(body);

  // Row 6: Choir Song | Manager + Members List
  appendPrintRowTable(body, [
    { label: 'Choir Song', value: safeStr(entry.choirSong) },
    { label: 'Manager', value: safeStr(entry.manager) },
  ]);
  appendTinyGap(body);

  appendPrintRowTable(body, [
    { label: 'Members List', value: safeStr(entry.membersList) },
  ]);
  appendTinyGap(body);

  // Row 7: Sermon Title + Flowing Sermon Content
  appendPrintRowTable(body, [
    {
      label: 'Sermon Title',
      value: safeStr(entry.sermonTitle),
      options: { fontSize: 10.2, boldValue: true, fontFamily: 'Georgia' },
    },
  ]);
  appendTinyGap(body);

  appendPrintRowTable(body, [
    {
      label: 'Sermon Content',
      value: entry.sermonContent || '',
      options: { fontSize: 9.2, lineSpacing: 1.32 },
    },
  ]);

  const files = Array.isArray(entry.sermonFiles) ? entry.sermonFiles : [];
  if (files.length > 0) {
    const fileNames = files.map((f) => safeStr(f.name)).filter(Boolean).join(', ');
    if (fileNames) {
      const attPara = body.appendParagraph(`Sermon Audio / Files: ${fileNames}`);
      styleCompactParagraph(attPara, 8, '#5d554b', false, 'Arial');
      attPara.setSpacingBefore(3);
    }
  }
  appendTinyGap(body);

  // Row 8: Closing Song | Closing Prayer
  appendPrintRowTable(body, [
    { label: 'Closing Song', value: safeStr(entry.closingSong) },
    { label: 'Closing Prayer', value: safeStr(entry.closingPrayer) },
  ]);
  appendTinyGap(body);

  // Row 9: Announcement
  appendPrintRowTable(body, [
    {
      label: 'Announcement',
      value: entry.announcement || '',
      options: { fontSize: 9.2, lineSpacing: 1.25 },
    },
  ]);

  doc.saveAndClose();
  return { ok: true, docId: doc.getId() };
}

function savePostAsGoogleDoc(payload) {
  const post = payload.post || {};
  const existingDocId = safeStr(payload.existingDocId);
  const { postsFolder } = getUserTargetFolders(ADMIN_EMAIL, true);

  const datePart = safeStr(post.date) || 'Undated';
  const timePart = safeStr(post.time) || '';
  const titlePart = safeStr(post.title) || 'Untitled Post';
  const docTitle = `${datePart}${timePart ? ' ' + timePart : ''} - ${titlePart}`.slice(0, 120);

  let doc;
  if (existingDocId) {
    try {
      doc = DocumentApp.openById(existingDocId);
      doc.setName(docTitle);
      ensureFileInFolder(doc.getId(), postsFolder);
    } catch (e) {
      doc = null;
    }
  }

  if (!doc) {
    doc = DocumentApp.create(docTitle);
    ensureFileInFolder(doc.getId(), postsFolder);
  }

  const body = doc.getBody();
  body.clear();
  body.setMarginTop(MARGIN_03_IN_PT);
  body.setMarginBottom(MARGIN_03_IN_PT);
  body.setMarginLeft(MARGIN_03_IN_PT);
  body.setMarginRight(MARGIN_03_IN_PT);

  const heading = body.appendParagraph(titlePart);
  heading.setHeading(DocumentApp.ParagraphHeading.HEADING1);

  const meta = body.appendParagraph(
    `Date: ${datePart}${timePart ? '   |   Time: ' + timePart : ''}   |   Visibility: ${
      post.visible === false ? 'Hidden' : 'Shown'
    }`
  );
  meta.editAsText().setItalic(true);

  if (safeStr(post.imageUrl)) {
    body.appendParagraph(`Image: ${safeStr(post.imageUrl)}`);
  }

  body.appendParagraph('');
  const contentPara = body.appendParagraph(safeStr(post.content));
  contentPara.setLineSpacing(1.4);

  const embeds = Array.isArray(post.embedUrls) ? post.embedUrls : [];
  if (embeds.length > 0) {
    body.appendParagraph('');
    const embHead = body.appendParagraph('Embedded Links');
    embHead.setHeading(DocumentApp.ParagraphHeading.HEADING3);
    embeds.forEach((u) => {
      body.appendListItem(safeStr(u));
    });
  }

  doc.saveAndClose();
  return { ok: true, docId: doc.getId() };
}

function initResumableUpload(payload) {
  const { uploadsFolder } = getUserTargetFolders(
    payload.ownerEmail,
    payload.isAdmin
  );
  const fileName = safeStr(payload.fileName) || `upload-${Date.now()}`;
  const mimeType = safeStr(payload.mimeType) || 'application/octet-stream';
  const fileSize = Number(payload.fileSize || 0);
  const origin = safeStr(payload.origin);

  const metadata = {
    name: fileName,
    mimeType: mimeType,
    parents: [uploadsFolder.getId()],
  };

  const headers = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': mimeType,
    'X-Upload-Content-Length': String(fileSize),
  };
  if (origin) {
    headers['Origin'] = origin;
  }

  const res = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size',
    {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: headers,
      payload: JSON.stringify(metadata),
      muteHttpExceptions: true,
    }
  );

  const code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    return {
      ok: false,
      error: `Drive upload init failed (${code}): ${res.getContentText()}`,
    };
  }

  const allHeaders = res.getAllHeaders();
  const sessionUri = allHeaders['Location'] || allHeaders['location'];
  if (!sessionUri) {
    return { ok: false, error: 'Missing Location header from Drive API.' };
  }

  return { ok: true, sessionUri: sessionUri };
}

function makeFilePublicForDisplay(payload) {
  const fileId = safeStr(payload.fileId);
  if (!fileId) return { ok: false, error: 'Missing fileId' };
  const file = DriveApp.getFileById(fileId);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    ok: true,
    imageUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
  };
}

function trashDriveDoc(payload) {
  const docId = safeStr(payload.docId);
  if (!docId) return { ok: true };
  try {
    DriveApp.getFileById(docId).setTrashed(true);
  } catch (e) {
    // Ignore if already deleted
  }
  return { ok: true };
}

function getFileMedia(payload) {
  const fileId = safeStr(payload.fileId);
  if (!fileId) return { ok: false, error: 'Missing fileId' };

  const file = DriveApp.getFileById(fileId);
  const size = file.getSize();
  const mimeType = file.getMimeType() || 'application/octet-stream';

  if (size <= 24 * 1024 * 1024) {
    const bytes = file.getBlob().getBytes();
    const base64 = Utilities.base64Encode(bytes);
    return {
      ok: true,
      mode: 'data',
      mimeType: mimeType,
      name: file.getName(),
      base64: base64,
    };
  }

  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    ok: true,
    mode: 'embed',
    mimeType: mimeType,
    name: file.getName(),
    previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
  };
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    if (data.action === 'ensureUserFolders') {
      const folders = getUserTargetFolders(data.ownerEmail, data.isAdmin);
      return jsonResponse({
        ok: true,
        ownerEmail: folders.ownerEmail,
        hasPostsFolder: Boolean(folders.postsFolder),
      });
    }
    if (data.action === 'saveDoc') {
      return jsonResponse(saveEntryAsGoogleDoc(data));
    }
    if (data.action === 'savePostDoc') {
      return jsonResponse(savePostAsGoogleDoc(data));
    }
    if (data.action === 'initUpload') {
      return jsonResponse(initResumableUpload(data));
    }
    if (data.action === 'makePublicImage') {
      return jsonResponse(makeFilePublicForDisplay(data));
    }
    if (data.action === 'getFileMedia') {
      return jsonResponse(getFileMedia(data));
    }
    if (data.action === 'trashDoc') {
      return jsonResponse(trashDriveDoc(data));
    }
    if (data.action === 'ping') {
      getUserTargetFolders(data.ownerEmail, data.isAdmin);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: 'Worship Diary Drive Bridge' });
}
